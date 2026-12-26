using TimeIsNow.Application.Features.Practices;
using TimeIsNow.Application.Interfaces.Services;

namespace TimeIsNow.Application.Services;

/// <summary>
/// Deterministic plan generator used when no AI provider is configured (or the AI call fails).
/// It is prompt-aware: known practice domains get real, topic-specific sessions; anything else gets a
/// concrete warm-up / drill / review structure instead of generic "run through your practice" filler.
/// </summary>
public sealed class TemplatePlanGenerator : IPracticePlanGenerator
{
    private const int DefaultSessionsPerDay = 3;
    private const int DefaultDurationDays = 21;
    private const int DefaultSessionMinutes = 10;
    private const string PromptToken = "{{prompt}}";

    private sealed record Slot(string Name, string TimeOfDay, int Minutes, string Instructions);

    private sealed record Recipe(string[] Keywords, Slot[] Slots);

    private static readonly Recipe[] Recipes =
    [
        new(
            ["chakra"],
            [
                new Slot(
                    "Root to crown scan",
                    "Morning",
                    10,
                    "Sit with your feet flat on the floor and take five slow breaths. Move your attention up through the seven centres — root, sacral, solar plexus, heart, throat, third eye, crown — about a minute each. Note which one felt dull or blocked; that is today's focus."
                ),
                new Slot(
                    "Single-chakra reset",
                    "Midday",
                    8,
                    "Return to the centre you noted this morning. Rest your attention there and breathe into it for ten breaths, silently holding its seed sound (Lam, Vam, Ram, Yam, Ham, Om) if that helps. Sit still for one minute before getting up."
                ),
                new Slot(
                    "Ground and balance",
                    "Afternoon",
                    10,
                    "Stand with your feet hip-width apart and let your arms hang. Alternate attention between root and crown for ten rounds, feeling both ends of the channel open as you go. Finish by pressing both feet down and exhaling slowly three times."
                ),
                new Slot(
                    "Heart-centred close",
                    "Evening",
                    10,
                    "Sit or lie down with a hand on your chest. Breathe in for four and out for six for five minutes, then sit quietly and name one thing you handled well today. Stop before you get restless rather than pushing to the end."
                ),
                new Slot(
                    "Dissolving wind-down",
                    "Night",
                    8,
                    "Lie down and take ten unhurried breaths. Sweep your attention from crown down to root, letting each area go soft as you pass it. Fall asleep to the rhythm instead of trying to finish perfectly."
                ),
                new Slot(
                    "Two-minute chakra tap",
                    "Anytime",
                    5,
                    "Three slow breaths, then one quick pass up the seven centres at a few seconds each. Use it when you feel scattered and want to resettle before starting something."
                ),
            ]
        ),
        new(
            ["breath", "breathing", "meditat", "pranayama", "mindful", "calm"],
            [
                new Slot(
                    "Box breathing",
                    "Morning",
                    10,
                    "Sit upright and breathe in for four, hold for four, out for four, hold for four. Run ten rounds without forcing the count, and notice afterwards how many rounds you got through without losing the pattern."
                ),
                new Slot(
                    "4-7-8 reset",
                    "Midday",
                    8,
                    "Inhale through the nose for four, hold for seven, exhale through the mouth for eight. Eight rounds is the target — stop earlier if you feel light-headed. Keep your jaw and tongue relaxed."
                ),
                new Slot(
                    "Coherent breathing",
                    "Afternoon",
                    10,
                    "Breathe in for five and a half, out for five and a half, for ten minutes. Count full cycles in your head; anything above fifty-five means you kept a steady rhythm."
                ),
                new Slot(
                    "Long-exhale wind-down",
                    "Evening",
                    10,
                    "Inhale for four and exhale for eight, ten minutes, shoulders heavy. If the long exhale feels strained, shorten it by a count rather than giving up on the rhythm."
                ),
                new Slot(
                    "Lying body scan",
                    "Night",
                    8,
                    "Lie on your back and take ten slow breaths. Sweep attention from feet to scalp, releasing anything tight on the out-breath. You are allowed to fall asleep mid-scan."
                ),
                new Slot(
                    "Three-breath pause",
                    "Anytime",
                    5,
                    "Three breaths, each a little longer than the last. Use it between tasks — before email, after a call — to reset without needing a quiet room."
                ),
            ]
        ),
        new(
            ["stretch", "mobility", "yoga", "posture", "flexib", "back pain"],
            [
                new Slot(
                    "Joint rotations",
                    "Morning",
                    8,
                    "Start at the ankles and work up: ankles, knees, hips, spine, shoulders, neck, five slow circles each way. Move smaller than feels impressive — this is oiling the hinges, not a workout."
                ),
                new Slot(
                    "Hips and hamstrings",
                    "Midday",
                    10,
                    "Hold a low lunge for 45 seconds a side, then a seated forward fold for a minute, then figure-four each side. Breathe out into the tight spot instead of bouncing into it."
                ),
                new Slot(
                    "Thoracic opener",
                    "Afternoon",
                    10,
                    "Sit tall and thread one arm under the other for a slow twist, then open into a doorway chest stretch. Two rounds each side, forty seconds per position, keeping your ribs down."
                ),
                new Slot(
                    "Gentle evening flow",
                    "Evening",
                    10,
                    "Cat-cow for ten rounds, child's pose for a minute, then a reclined twist each side. Keep everything comfortable enough that you could hold it for a film scene."
                ),
                new Slot(
                    "Legs up the wall",
                    "Night",
                    8,
                    "Lie with your legs up the wall, arms out, for five to eight minutes. Let your breath get quiet and let your lower back flatten into the floor."
                ),
                new Slot(
                    "Desk reset",
                    "Anytime",
                    5,
                    "Stand, roll your shoulders back ten times, do five slow neck turns each way, then twenty seconds of calf raises. Enough to undo forty minutes of sitting."
                ),
            ]
        ),
        new(
            ["guitar", "piano", "music", "chord", "drum", "sing", "violin", "bass"],
            [
                new Slot(
                    "Warm-up and scales",
                    "Morning",
                    10,
                    "Two minutes of slow finger work or scales at half speed, then one scale with a metronome. Speed only counts once the notes are clean, so keep the click slow."
                ),
                new Slot(
                    "Chord changes",
                    "Midday",
                    10,
                    "Set a metronome to a speed you can play cleanly and change between two chords on every click. Ten minutes of that beats an hour of noodling."
                ),
                new Slot(
                    "One hard bar",
                    "Afternoon",
                    15,
                    "Pick the single hardest bar or phrase in what you are learning and loop it slowly, ten clean repetitions before speeding up. Stop at the first sloppy rep and slow back down."
                ),
                new Slot(
                    "Play-through",
                    "Evening",
                    10,
                    "Play one piece start to finish without stopping, even through mistakes. Then replay only the two spots that broke and log what you fixed."
                ),
                new Slot(
                    "Ear training",
                    "Night",
                    8,
                    "Listen to one short passage with full attention, then try to hum or play back its melody. Repeat the passage twice — no multi-tasking, no scrolling."
                ),
                new Slot(
                    "Hands-only drill",
                    "Anytime",
                    5,
                    "Five minutes on just the hand that is lagging: finger independence, string crossing, or a single pattern. Silent repetition away from the instrument counts too."
                ),
            ]
        ),
        new(
            ["spanish", "french", "german", "japanese", "hindi", "italian", "korean", "language", "vocab"],
            [
                new Slot(
                    "Ten new words",
                    "Morning",
                    10,
                    "Learn ten new words with the sentence you found each in, not in isolation. Say each one aloud twice and put the three hardest into tomorrow's review."
                ),
                new Slot(
                    "Listening pass",
                    "Midday",
                    10,
                    "Play two minutes of native audio and listen twice: once for the gist, once for detail. Write down every word you recognised, then check the transcript for what you missed."
                ),
                new Slot(
                    "Speak aloud",
                    "Afternoon",
                    10,
                    "Shadow a short recording — say it a half-second behind the speaker, copying rhythm more than perfect sound. Do it three times and notice one sound that got easier."
                ),
                new Slot(
                    "Three sentences",
                    "Evening",
                    10,
                    "Write three sentences about your day using today's grammar point or vocabulary. Read them out loud, then correct only one thing rather than rewriting everything."
                ),
                new Slot(
                    "Card review",
                    "Night",
                    8,
                    "Review yesterday's cards before adding new ones. Mark a card as known only if you produced the answer without hesitating."
                ),
                new Slot(
                    "Five cards",
                    "Anytime",
                    5,
                    "Five cards, out loud, in a gap in your day. Short daily contact beats a long weekly session."
                ),
            ]
        ),
        new(
            ["cod", "program", "python", "javascript", "algorithm", "leetcode", "rust", "sql", "java"],
            [
                new Slot(
                    "Warm-up problem",
                    "Morning",
                    10,
                    "Solve one small problem you already know how to do, no timer, just to get your hands moving. Say the approach out loud before typing anything."
                ),
                new Slot(
                    "One algorithm by hand",
                    "Midday",
                    10,
                    "Take one data structure or algorithm and trace it on paper with a small input. Write the invariant you rely on in one sentence."
                ),
                new Slot(
                    "Hard problem",
                    "Afternoon",
                    15,
                    "Attempt one problem above your comfort level for fifteen minutes with no solution open. Write down where you got stuck — that note is the real output of the session."
                ),
                new Slot(
                    "Review and rewrite",
                    "Evening",
                    10,
                    "Revisit this morning's solution and rewrite it shorter or clearer. Then read one solution from someone else and steal exactly one idea."
                ),
                new Slot(
                    "Flashcards",
                    "Night",
                    8,
                    "Review your note cards on syntax and complexity. Anything you missed goes to the front of tomorrow's queue."
                ),
                new Slot(
                    "One snippet",
                    "Anytime",
                    5,
                    "Write one small function from memory, then check the docs. Five minutes, no project setup, no rabbit holes."
                ),
            ]
        ),
        new(
            ["writ", "journal", "essay", "blog", "poetry", "novel"],
            [
                new Slot(
                    "Morning pages",
                    "Morning",
                    10,
                    "Fill one page without stopping or editing. If you get stuck, write the last sentence again and keep going — the point is motion, not quality."
                ),
                new Slot(
                    "One paragraph",
                    "Midday",
                    10,
                    "Draft a single strong paragraph for the piece you care about. Start with the claim, then the evidence, then the consequence."
                ),
                new Slot(
                    "Edit pass",
                    "Afternoon",
                    10,
                    "Edit yesterday's draft for one thing only: cut every sentence that does not earn its place. Do not fix style and structure in the same pass."
                ),
                new Slot(
                    "Evening reflection",
                    "Evening",
                    10,
                    "Write five sentences on what today actually felt like. Use concrete nouns and skip the summary voice."
                ),
                new Slot(
                    "Read it back",
                    "Night",
                    8,
                    "Read today's writing out loud and mark the two places you stumbled. Those are your edits for tomorrow."
                ),
                new Slot(
                    "One sentence",
                    "Anytime",
                    5,
                    "Write one good sentence about the thing you are avoiding. It keeps the thread alive on bad days."
                ),
            ]
        ),
    ];

    private static readonly Slot[] GenericSlots =
    [
        new Slot(
            "Warm-up and first piece",
            "Morning",
            10,
            "Take two minutes of easy movement or breathing to arrive, then split {{prompt}} into its three smallest parts. Spend the rest of the session on part one only, and note which part felt harder than expected."
        ),
        new Slot(
            "Focused drill",
            "Midday",
            10,
            "Do a fast, deliberate pass at {{prompt}}: ten slow repetitions or one focused block, whichever fits. Keep a short pause between reps so you notice what changes instead of grinding through on autopilot."
        ),
        new Slot(
            "Real-world test",
            "Afternoon",
            15,
            "Use {{prompt}} in conditions closer to real life than practice — standing up, in public, with a distraction, or against a clock. Note the one thing that broke under the pressure."
        ),
        new Slot(
            "Weak-spot repair",
            "Evening",
            10,
            "Go straight to the hardest part you noted today and stay there for the whole session. Slow it down until it is clean, then do it once at normal speed."
        ),
        new Slot(
            "Mental replay",
            "Night",
            8,
            "Lying down, replay {{prompt}} in your head from start to finish in real time. Where the mental picture goes blank is exactly what to practise tomorrow."
        ),
        new Slot(
            "One-minute version",
            "Anytime",
            5,
            "Do the smallest complete version of {{prompt}} you can in a minute. Keeping contact on a busy day matters more than a perfect session."
        ),
    ];

    public Task<PracticePlanDraftDto> GenerateAsync(
        PracticePlanRequest request, CancellationToken cancellationToken = default)
    {
        var prompt = request.Prompt.Trim();
        var sessionsPerDay = Math.Clamp(request.SessionsPerDay ?? DefaultSessionsPerDay, 1, 6);
        var durationDays = Math.Clamp(request.Days ?? DefaultDurationDays, 1, 365);
        var title = char.ToUpperInvariant(prompt[0]) + prompt[1..];
        var topic = prompt.ToLowerInvariant();

        var recipe = Recipes.FirstOrDefault(candidate =>
            candidate.Keywords.Any(keyword => topic.Contains(keyword, StringComparison.OrdinalIgnoreCase)));

        var slots = (recipe?.Slots ?? GenericSlots)
            .Select(slot => slot with { Instructions = slot.Instructions.Replace(PromptToken, topic) })
            .ToArray();

        var sessions = new List<PracticePlanSessionDto>();
        for (var i = 0; i < sessionsPerDay; i++)
        {
            var slot = slots[i % slots.Length];
            sessions.Add(new PracticePlanSessionDto
            {
                Name = slot.Name,
                TimeOfDay = slot.TimeOfDay,
                DurationMinutes = slot.Minutes > 0 ? slot.Minutes : DefaultSessionMinutes,
                Instructions = slot.Instructions,
            });
        }

        var draft = new PracticePlanDraftDto
        {
            Title = title,
            Overview =
                $"A {durationDays}-day plan for {topic}, with {sessionsPerDay} short session{(sessionsPerDay == 1 ? "" : "s")} a day. " +
                "Week one, do the sessions exactly as written. Week two, hold each rep or position a little longer. From week three, add one detail you noticed was missing. " +
                "Mark each session done right after you finish it — the streak, not a perfect day, is what makes this stick.",
            StartDate = request.StartDate ?? DateOnly.FromDateTime(DateTime.UtcNow),
            SessionsPerDay = sessionsPerDay,
            DurationDays = durationDays,
            Sessions = sessions,
            Source = "template",
        };

        return Task.FromResult(draft);
    }
}
