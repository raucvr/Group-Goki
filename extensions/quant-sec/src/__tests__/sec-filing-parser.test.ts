import { describe, expect, it } from "vitest";
import { extractFinancialHighlights, extractKeySections, parse10KSections } from "../sec-filing-parser.js";

const MOCK_10K_HTML = `
<html>
<body>
<h2><b>Item 1. Business</b></h2>
<p>The Company designs, manufactures and markets smartphones, personal computers,
tablets, wearables and accessories. Revenue grew to $100 billion in fiscal 2024.</p>

<h2><b>Item 1A. Risk Factors</b></h2>
<p>Global economic conditions may adversely affect the Company. Supply chain
disruptions could impact product availability. New regulatory requirements
in the EU may increase compliance costs.</p>

<h2><b>Item 2. Properties</b></h2>
<p>The Company's corporate headquarters is located in Cupertino, California.</p>

<h2><b>Item 7. Management&#39;s Discussion and Analysis</b></h2>
<p>Total net revenue was $394.3 billion for the fiscal year. Net income was
$97.0 billion. Diluted earnings per share was $6.42. The Company returned
$90 billion to shareholders through dividends and share repurchases.</p>

<h2><b>Item 8. Financial Statements and Supplementary Data</b></h2>
<p>Consolidated statements of operations and balance sheet data.</p>

<h2><b>Item 9. Changes in and Disagreements With Accountants</b></h2>
<p>None.</p>
</body>
</html>
`;

describe("sec-filing-parser", () => {
  describe("parse10KSections", () => {
    it("extracts all sections from HTML", () => {
      const sections = parse10KSections(MOCK_10K_HTML);
      expect(sections.length).toBeGreaterThanOrEqual(5);
    });

    it("identifies Item 1 (Business)", () => {
      const sections = parse10KSections(MOCK_10K_HTML);
      const business = sections.find((s) => s.itemNumber === "Item 1");
      expect(business).toBeDefined();
      expect(business!.name).toBe("Business");
      expect(business!.content).toContain("smartphones");
    });

    it("identifies Item 1A (Risk Factors)", () => {
      const sections = parse10KSections(MOCK_10K_HTML);
      const risks = sections.find((s) => s.itemNumber === "Item 1A");
      expect(risks).toBeDefined();
      expect(risks!.content).toContain("adversely affect");
    });

    it("identifies Item 7 (MD&A)", () => {
      const sections = parse10KSections(MOCK_10K_HTML);
      const mda = sections.find((s) => s.itemNumber === "Item 7");
      expect(mda).toBeDefined();
      expect(mda!.content).toContain("revenue");
    });

    it("identifies Item 8 (Financial Statements)", () => {
      const sections = parse10KSections(MOCK_10K_HTML);
      const fin = sections.find((s) => s.itemNumber === "Item 8");
      expect(fin).toBeDefined();
    });

    it("strips HTML tags from content", () => {
      const sections = parse10KSections(MOCK_10K_HTML);
      for (const section of sections) {
        expect(section.content).not.toContain("<b>");
        expect(section.content).not.toContain("<p>");
        expect(section.content).not.toContain("<h2>");
      }
    });

    it("returns empty array for non-10K content", () => {
      const sections = parse10KSections("<html><body><p>Hello world</p></body></html>");
      expect(sections).toHaveLength(0);
    });
  });

  describe("extractKeySections", () => {
    it("filters to only key sections (1, 1A, 7, 8)", () => {
      const allSections = parse10KSections(MOCK_10K_HTML);
      const keySections = extractKeySections(allSections);

      const itemNumbers = keySections.map((s) => s.itemNumber);
      expect(itemNumbers).toContain("Item 1");
      expect(itemNumbers).toContain("Item 1A");
      expect(itemNumbers).toContain("Item 7");
      expect(itemNumbers).toContain("Item 8");
      expect(itemNumbers).not.toContain("Item 2");
      expect(itemNumbers).not.toContain("Item 9");
    });
  });

  describe("extractFinancialHighlights", () => {
    it("extracts revenue from MD&A section", () => {
      const sections = parse10KSections(MOCK_10K_HTML);
      const highlights = extractFinancialHighlights(sections);
      expect(highlights.revenue).toBeDefined();
      expect(highlights.revenue).toContain("394.3");
    });

    it("extracts net income from MD&A section", () => {
      const sections = parse10KSections(MOCK_10K_HTML);
      const highlights = extractFinancialHighlights(sections);
      expect(highlights.netIncome).toBeDefined();
      expect(highlights.netIncome).toContain("97.0");
    });

    it("extracts EPS from MD&A section", () => {
      const sections = parse10KSections(MOCK_10K_HTML);
      const highlights = extractFinancialHighlights(sections);
      expect(highlights.eps).toBeDefined();
      expect(highlights.eps).toContain("6.42");
    });

    it("returns empty object when no MD&A section", () => {
      const highlights = extractFinancialHighlights([]);
      expect(Object.keys(highlights)).toHaveLength(0);
    });
  });
});
