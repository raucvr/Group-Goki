import Foundation

public enum GroupGokiRemindersCommand: String, Codable, Sendable {
    case list = "reminders.list"
    case add = "reminders.add"
}

public enum GroupGokiReminderStatusFilter: String, Codable, Sendable {
    case incomplete
    case completed
    case all
}

public struct GroupGokiRemindersListParams: Codable, Sendable, Equatable {
    public var status: GroupGokiReminderStatusFilter?
    public var limit: Int?

    public init(status: GroupGokiReminderStatusFilter? = nil, limit: Int? = nil) {
        self.status = status
        self.limit = limit
    }
}

public struct GroupGokiRemindersAddParams: Codable, Sendable, Equatable {
    public var title: String
    public var dueISO: String?
    public var notes: String?
    public var listId: String?
    public var listName: String?

    public init(
        title: String,
        dueISO: String? = nil,
        notes: String? = nil,
        listId: String? = nil,
        listName: String? = nil)
    {
        self.title = title
        self.dueISO = dueISO
        self.notes = notes
        self.listId = listId
        self.listName = listName
    }
}

public struct GroupGokiReminderPayload: Codable, Sendable, Equatable {
    public var identifier: String
    public var title: String
    public var dueISO: String?
    public var completed: Bool
    public var listName: String?

    public init(
        identifier: String,
        title: String,
        dueISO: String? = nil,
        completed: Bool,
        listName: String? = nil)
    {
        self.identifier = identifier
        self.title = title
        self.dueISO = dueISO
        self.completed = completed
        self.listName = listName
    }
}

public struct GroupGokiRemindersListPayload: Codable, Sendable, Equatable {
    public var reminders: [GroupGokiReminderPayload]

    public init(reminders: [GroupGokiReminderPayload]) {
        self.reminders = reminders
    }
}

public struct GroupGokiRemindersAddPayload: Codable, Sendable, Equatable {
    public var reminder: GroupGokiReminderPayload

    public init(reminder: GroupGokiReminderPayload) {
        self.reminder = reminder
    }
}
