import type { FilingSection } from "./types.js";

type SectionDefinition = {
  readonly itemNumber: string;
  readonly name: string;
  readonly pattern: RegExp;
};

const SECTION_DEFINITIONS: readonly SectionDefinition[] = [
  {
    itemNumber: "Item 1",
    name: "Business",
    pattern: /Item\s*1[.\s\u00a0]*(?:&#160;)?Business/i,
  },
  {
    itemNumber: "Item 1A",
    name: "Risk Factors",
    pattern: /Item\s*1A[.\s\u00a0]*(?:&#160;)?Risk\s*Factors/i,
  },
  {
    itemNumber: "Item 1B",
    name: "Unresolved Staff Comments",
    pattern: /Item\s*1B[.\s\u00a0]*(?:&#160;)?Unresolved\s*Staff/i,
  },
  {
    itemNumber: "Item 2",
    name: "Properties",
    pattern: /Item\s*2[.\s\u00a0]*(?:&#160;)?Properties/i,
  },
  {
    itemNumber: "Item 3",
    name: "Legal Proceedings",
    pattern: /Item\s*3[.\s\u00a0]*(?:&#160;)?Legal\s*Proceedings/i,
  },
  {
    itemNumber: "Item 5",
    name: "Market for Common Equity",
    pattern: /Item\s*5[.\s\u00a0]*(?:&#160;)?Market\s*for/i,
  },
  {
    itemNumber: "Item 6",
    name: "Selected Financial Data",
    pattern: /Item\s*6[.\s\u00a0]*(?:&#160;)?(?:Selected\s*Financial|\[Reserved\])/i,
  },
  {
    itemNumber: "Item 7",
    name: "Management's Discussion and Analysis",
    pattern: /Item\s*7[.\s\u00a0]*(?:&#160;)?Management/i,
  },
  {
    itemNumber: "Item 7A",
    name: "Quantitative and Qualitative Disclosures About Market Risk",
    pattern: /Item\s*7A[.\s\u00a0]*(?:&#160;)?Quantitative/i,
  },
  {
    itemNumber: "Item 8",
    name: "Financial Statements and Supplementary Data",
    pattern: /Item\s*8[.\s\u00a0]*(?:&#160;)?Financial\s*Statements/i,
  },
  {
    itemNumber: "Item 9",
    name: "Changes in and Disagreements With Accountants",
    pattern: /Item\s*9[.\s\u00a0]*(?:&#160;)?Changes\s*in/i,
  },
  {
    itemNumber: "Item 9A",
    name: "Controls and Procedures",
    pattern: /Item\s*9A[.\s\u00a0]*(?:&#160;)?Controls/i,
  },
];

const KEY_SECTIONS = new Set(["Item 1", "Item 1A", "Item 7", "Item 8"]);

function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s{2,}/g, " ")
    .trim();
}

type SectionBoundary = {
  readonly definition: SectionDefinition;
  readonly startIndex: number;
};

function findSectionBoundaries(text: string): readonly SectionBoundary[] {
  const boundaries: SectionBoundary[] = [];

  for (const def of SECTION_DEFINITIONS) {
    const match = def.pattern.exec(text);
    if (match) {
      boundaries.push({
        definition: def,
        startIndex: match.index,
      });
    }
  }

  return boundaries.sort((a, b) => a.startIndex - b.startIndex);
}

const MAX_SECTION_LENGTH = 50_000;

export function parse10KSections(htmlContent: string): readonly FilingSection[] {
  const text = stripHtmlTags(htmlContent);
  const boundaries = findSectionBoundaries(text);

  if (boundaries.length === 0) {
    return [];
  }

  const sections: FilingSection[] = [];

  for (let i = 0; i < boundaries.length; i++) {
    const current = boundaries[i]!;
    const next = boundaries[i + 1];
    const endIndex = next ? next.startIndex : text.length;

    const rawContent = text.slice(current.startIndex, endIndex).trim();
    const content =
      rawContent.length > MAX_SECTION_LENGTH
        ? `${rawContent.slice(0, MAX_SECTION_LENGTH)}... [truncated]`
        : rawContent;

    sections.push({
      itemNumber: current.definition.itemNumber,
      name: current.definition.name,
      content,
    });
  }

  return sections;
}

export function extractKeySections(
  sections: readonly FilingSection[],
): readonly FilingSection[] {
  return sections.filter((s) => KEY_SECTIONS.has(s.itemNumber));
}

export function extractFinancialHighlights(
  sections: readonly FilingSection[],
): Record<string, string> {
  const highlights: Record<string, string> = {};
  const mdaSection = sections.find((s) => s.itemNumber === "Item 7");

  if (!mdaSection) return highlights;

  const text = mdaSection.content;

  const revenueMatch =
    /(?:total\s+)?(?:net\s+)?revenue[s]?\s*(?:was|were|of|:)?\s*\$?([\d,.]+)\s*(billion|million|thousand)?/i.exec(
      text,
    );
  if (revenueMatch) {
    highlights.revenue = `$${revenueMatch[1]} ${revenueMatch[2] ?? ""}`.trim();
  }

  const netIncomeMatch =
    /net\s+income\s*(?:was|were|of|:)?\s*\$?([\d,.]+)\s*(billion|million|thousand)?/i.exec(text);
  if (netIncomeMatch) {
    highlights.netIncome = `$${netIncomeMatch[1]} ${netIncomeMatch[2] ?? ""}`.trim();
  }

  const epsMatch =
    /(?:diluted\s+)?earnings\s+per\s+share\s*(?:was|were|of|:)?\s*\$?([\d,.]+)/i.exec(text);
  if (epsMatch) {
    highlights.eps = `$${epsMatch[1]}`;
  }

  return highlights;
}
