namespace TimeIsNow.Application.Common.Defaults;

public static class FinanceCategoryDefaults
{
    public static readonly (string Name, string Color)[] All =
    [
        ("Food", "#F97316"),
        ("Recharge", "#0EA5E9"),
        ("Rent", "#8B5CF6"),
        ("Transport", "#14B8A6"),
        ("Shopping", "#EC4899"),
        ("Bills", "#F59E0B"),
        ("Health", "#EF4444"),
        ("Entertainment", "#A855F7"),
        ("Education", "#3B82F6"),
        ("Salary", "#22C55E"),
        ("Savings", "#6366F1"),
        ("Other", "#6B7280"),
    ];

    public static string ColorAt(int index) => All[index % All.Length].Color;
}
