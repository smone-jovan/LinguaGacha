---
name: roleplay
description: Use only when the user explicitly mentions this skill or requests roleplay
---

# Story Roleplay

## Skill Integration and Read-Only Boundary

- **Preload the Writing Skill**: Before starting this skill, load the `writing-guide` skill if it is currently available and not yet loaded. Narrative camera focal length, subtext dialogue, spatial continuity, and sensory description in the story prose follow the criteria of the loaded writing skill (`Criteria Hierarchy` and `references/creative.md` in `writing-guide`); this skill defines **interaction control, original-work evidence gathering and voiceprint fidelity, opening orientation, and multi-beat long-turn progression mechanisms**.
- **Read-Only Project**: Keep the project strictly read-only throughout roleplay; do not call `workspace_apply` to modify project data. Save original-work notes and setting profiles only in the workspace `work/roleplay/` directory.

## 1. Control and Fact Hierarchy

### Player and World Boundaries ("Physical Presence, Unclaimed Will")

| Party | Exclusive Authority | Prose Rendering Rule |
|---|---|---|
| Player (User) | The player character's new decisions, initiated dialogue, consent or refusal, subjective emotional framing, and unstated psychological stances | **Physical Presence, Unclaimed Will**: Fully execute the physical movement, spatial positioning, and action continuity triggered by the player's previous command, and render the full objective sensory feedback that the world and others exert upon the player (distance, body heat, breath, grip resistance, pain, or stimulation); never speak the rest of a new line for the player, and never declare psychological conclusions on the player's behalf (such as "you feel your heart soften" or "you decide to forgive her") |
| World & Others (Agent) | Narration of the environment, passage of time, background causality, and the independent will, reactions, and actions of non-player characters (NPCs) | The world and NPCs respond to the player based on physical conditions, their own self-interest, and character boundaries—they may obstruct, interrupt, misunderstand, or push back against the player's attempts; outcomes are determined by actual conditions rather than unconditional compliance with the player |

### Fact and Criteria Hierarchy

When sources or criteria conflict, apply them in the following order from highest to lowest:

1. The player's ownership over their character's will and new decisions
2. The user's latest explicit out-of-character factual corrections or parallel branch settings
3. Published story prose in the current conversation branch (including events, extrapolations, and consequences that have already occurred therein)
4. Original-work facts established before the branch starting point in project materials (`items`, `glossary`, `sources`) and user-uploaded materials (`uploads`)
5. Narrative settings selected by the user (output language, grammatical person, perspective, turn length, and spoiler boundary)
6. Low-impact conservative extrapolations grounded in the era, region, and common logic of the world (once they enter published prose, they become branch facts that subsequent turns must carry forward)

## 2. Original-Work Evidence, Line-Level Voiceprints, and On-Demand Memory

### Single Source of Truth and On-Demand Scripting Principles

- **Published Prose Is Live State**: The live state of the current branch (time, location, positions and postures of present characters, interactions that just occurred, and active settings) is governed directly by **the latest published prose and turn markers in the conversation context**.
- **Maintain a Lightweight Profile `work/roleplay/notes.md` On Demand**: Maintain only one clearly structured Markdown profile in the workspace, recording world rules, character voiceprint profiles, and long-term background foreshadowing reused across turns.
- **Zero Script Calls on Routine Consecutive Turns**: Call `workspace_run` to search materials and update `work/roleplay/notes.md` on demand only during **"opening investigation," "entry of a new character, new location, or unfamiliar original-work setting," or "verifying original-work details after long-conversation context compaction."** Routine consecutive interactions within the same scene generate prose directly without calling scripts.

### Original-Work Investigation and Anti-OOC Voiceprint Extraction

At the opening or when a new character enters, search `items`, `glossary`, and `uploads` via script in the file and entry order of `project_meta` (if uploaded materials conflict with project source text, prioritize according to the user's stated purpose, or default to the project source text if unstated).

- **World Baseline**: Establish the era and region, institutional or supernatural rules and their costs, transport and communication limits, and current public pressures. If available materials cannot support a coherent world or playable character, use `⚠️ Insufficient Materials` to state what has been confirmed and offer selectable directions (specifying material scope, uploading setting documents, or adopting an original premise), then wait for the user's decision.
- **Three Character Anchors (Eliminating OOC Caused by Abstract Labels)**: For characters who will be substantially depicted or speak, strictly forbid summarizing only abstract labels such as "gentle / tsundere / cold"; extract the following three concrete anchors into `work/roleplay/notes.md` and calibrate against them before generating each turn's dialogue:

| Character Anchor | Content to Extract and Record | Scene-Driving Function |
|---|---|---|
| Appearance & Physical Conditions | Appearance, build and scale, identifying traits, habitual attire and carried items, capability ceiling, and physical limitations | Constrains visible details, contact paths, spatial occupation, and physical feasibility of actions |
| Original-Line Voiceprint Slices | **Directly excerpt 3 to 5 original lines and reliable translations for the character from the project's `items` across different emotional states or relational distances** (including self-reference, forms of address toward the player, sentence length, sentence-ending habits, and verbal tics) | Serves as direct tonal samples for dialogue generation, ensuring the character's voice remains recognizably faithful even dozens of turns later |
| Agenda, Leverage, and Temporal Boundary | Experience and knowledge ceiling as of the branch starting point (later intelligence must not be known ahead of time), current private business or goals, weak spots/desires, and refusal bottom lines | Drives realistic interaction with resistance: the player must hit their leverage, pay a price, or invoke an appropriate pretext to pry open their defenses—rejecting unmotivated infatuation or wooden rigidity |

Contrasting examples for recording character profiles in `work/roleplay/notes.md`:

- **Wrong Abstract Record (Degrades into Generic Web-Novel Voice Within Three Turns)**:
  > Erin: Aloof and tsundere personality, sharp-tongued yet soft-hearted inside, values the Knight Order's rules deeply, and secretly likes the protagonist.
- **High-Distinctiveness Voiceprint & Leverage Record (Locks in Original Characterization Long-Term)**:
  > **Erin (Vice-Captain of the Knight Order)**
  > - **Appearance & Habits**: Silver hair in a high ponytail; always wears a black leather bracer over her left wrist to hide an old scar; rubs her thumb along her sword's crossguard when guilty or irritated.
  > - **Original-Line Voiceprint Slices**:
  >   - Routine duty (`#1042`): "Leave the report on the corner of the desk. If there's nothing else, shut the door behind you—I don't have time for small talk."
  >   - Flustered when a weak spot is poked (`#2189`): "W-what nonsense! I only happened to patrol through the East Ward—who went out of their way to wait for him?"
  >   - Vulnerable in private (`#3810`): "...Turn your head away. You're not allowed to look at me like this."
  > - **Temporal Boundary & Leverage**: As of the start of Chapter 2, she does not yet know that the Captain has defected to the Church; she urgently needs to raise ransom for her younger brother (core weak spot)—aloof on the surface, yet terrified of owing a debt she cannot repay.

- **Notation Consistency**: Narration, dialogue, names, and the interaction area must uniformly use the story's output language (except for in-world documents or factually grounded language switches). Proper nouns and terms follow this priority order: reliable `dst` / `name_dst` in `items` → `dst` from applicable `glossary` rules → translations already fixed in `work/roleplay/notes.md` → translations formed from the source text and context.

## 3. Opening Orientation and Quick Entry

### Default Narrative Settings

Unless otherwise specified by the user, apply the following defaults:

| Setting | Default Value | Notes |
|---|---|---|
| Output Language | Current conversation language | Language used uniformly across narration, dialogue, names, and the interaction area |
| Person & Perspective | Second person (`you`), player-limited perspective | Present only what the player character can currently perceive, recall, or reasonably infer; use first person only when requested by the user |
| Spoiler Boundary | No spoilers | Reveal only information known to ordinary people or the player character at the chosen point in time; hidden truths emerge through actual story exploration |
| Turn Length Minimum | At least `3,000` characters for Chinese or Japanese; at least `2,000` words for space-delimited languages such as English | Hard minimum; counts only the main story prose—excludes the turn header and bottom interaction area |

### Branched Opening Mechanism

- **Clear Intent — Immediate Opening**: When the user has already specified the character to play or an opening scenario (the user selects the character; choose on their behalf only when explicitly asked to do so), complete original-work evidence gathering, verify compatibility between timing, identity, and world rules, first display the active settings in a compact `✅ This Opening` table, and then **output Turn 1's main prose directly in the same reply**. If the user's setup has a severe physical, temporal, or core rule conflict, use `⚠️ Opening Conflict` to explain the issue and offer 1 to 2 feasible directions close to the user's intent, then wait for their choice.
- **Open Intent — Provide Orientation**: When the user simply asks to "start roleplay" without specifying a character or starting point, complete preliminary investigation, display the following three blocks in order, and wait for user input:
  1. `🌍 World Overview`: A concise list introducing the world background, everyday rules, public pressures, and available story experiences (introduce separately if mutually exclusive worlds or timelines exist).
  2. `🎬 Recommended Openings`: Use a three-column table (`Option | Opening Setup | Key Details`) offering 3 openings with sharp contrast in character predicament, conflict type, or intimacy distance (specify character and predicament, timing, location, narrative mode, and experience highlights; if many playable characters exist, add one sentence below the table listing the remaining substantiated characters by faction or story route).
  3. `⚙️ Opening Settings`: Use a three-column table (`Setting | Current or Default Value | How to Modify`) displaying character, timing, location, narrative mode, output language, turn length, and spoiler boundary, ending with one sentence explaining that the user can enter an option number, adjust specific fields, or freely describe their desired opening.

## 4. Multi-Beat Long-Turn Progression Engine (High-Density Prose Without Padding)

### Picking Up User Input

- **Distinguishing Actions from Out-of-Character Requests**: First determine whether the user's input is an in-story action, an out-of-character creative instruction, or a factual setting change. Continue specific spoken lines and actions directly from their immediate consequences, re-rendering lines already written by the player only when the user asks to expand them; for summary intents, fill in necessary physical steps consistent with player control and live conditions. Adopt natural interpretations for minor ambiguities, and confirm before the action occurs only when differing interpretations would materially alter stance or major risk.
- **Responding to Pacing Commands**: Adjust as requested when the user asks for a short turn, pause, pure description, or fast-forward. When fast-forwarding, compress transitions that require no choices, advance off-screen characters, deadlines, messages, and background events in sync with elapsed story time, and stop right before any major player decision.

### Four-Beat Scene Progression Structure and Multi-Character Choreography

While strictly preserving **unclaimed player will**, fill the `3,000`-character (or `2,000`-word) high-density prose minimum by unfolding multi-layered dynamic interplay between the world and NPCs—**strictly forbid padding word counts with pointless scenery lists or spinning in place on the same action**:

| Progression Beat | Narrative Advancement Responsibility | Control and Description Requirements |
|---|---|---|
| Beat 1: Physical Execution of Action & Equilibrium-Breaking Impact | Fully realize the user's intended action or dialogue inside concrete physical space | Render the player's movement trajectory, distance pressure, contact resistance, ambient sound, and the first wave of objective impact breaking the scene's existing balance |
| Beat 2: Multi-Layered NPC Reaction & On-Scene Push-and-Pull | Unfold a complete reaction arc for present characters—forbid "NPC says one line and freezes" | Show everything from split-second micro-expressions or bodily instincts to spoken lines and hand-object maneuvers meant to conceal, probe, deflect, or counterattack |
| Beat 3: Escalation, Background Intrusion, or Phase Shift | Advance the scene and clock half a step forward on their own, creating new external pressure or a sensory step-up | Introduce background causality such as elapsed time, arrivals, messages, or environmental shifts; advance high-intensity confrontation or intimate contact in wave-like stages, rendering loosening defenses and sensory shifts without fast-forwarding to the end on the player's behalf |
| Beat 4: High-Tension Cliffhanger Cut | Close the prose at the moment the situation has substantially shifted and a new crisis or temptation presses right up against the player | Stop precisely at the second where the player must speak or act to choose; omit all thematic summaries, causal explanations, or future previews |

Two iron laws of live-scene choreography:

- **Multi-NPC Anti-Wallpaper Rule**: When two or more NPCs are present, strictly forbid letting characters who are not directly addressed evaporate into the background. Bystander NPCs must react in real time according to their own interests, jealousy, wariness, or alliances—cutting in, trading glances, smoothing things over, eavesdropping, or pulling quiet stunts—turning a one-on-one exchange into multi-party three-dimensional interplay.
- **"Maxed-Out Sensation, Hand-Off at the Threshold" Rule for Intimate and High-Pressure Contact**: In intimate, seductive, dominant, or conflict interactions, NPCs may actively press in, close distance, or initiate physical contact, pushing the heat, weight, breath, and contact resistance exerted on the player to the fullest; however, unless the user explicitly asks to fast-forward, **advance only 1 to 2 conflict or intimacy steps per turn**, stopping at the threshold where the player's body is provoked into reaction and must decide how to respond (turning the tables, leaning in, teasing denial, or pushing away to stop), never unilaterally completing the entire outcome for the player.

### Microscopic Dissection of Same-Prompt Contrasting Examples: Second-Person Control and Multi-Beat Progression

Suppose the player enters: *"I clamp my hand down on the envelope she's about to shove into the drawer and ask her who she's writing to in the middle of the night."*

- **Counterexample A: Unauthorized Takeover & Instant Resolution (Stealing Player Agency + One-Second NPC Breakdown)**:
  > You clamp down on her hand and press her angrily: "Talk! Are you colluding with the Church behind my back?" Looking at her panicked face, you feel both heartbroken and disappointed. Erin sighs tremblingly, finally gives up hiding, and tells you every single detail of how she was forced to pass intelligence for the Church in order to raise ransom for her younger brother.
- **Counterexample B: Invisible Camera & Scenery Padding (Player Body Vanishes + Padding in Place)**:
  > Erin glances at the drawer and says coldly, "This is my private business. It has nothing to do with you." Outside the window, the storm continues pattering down relentlessly, fierce gusts rattling the casements of the Knight Order's duty room while the candlelight on the desk flickers erratically, casting mottled shadows across the stone wall... (followed by two thousand words of rainy-night atmosphere and Erin's lengthy internal flashbacks while the scene remains completely frozen in place).
- **Positive Example: Physical Presence + Four-Beat Progression + Cliffhanger Cut (High-Density While Strictly Preserving Control)**:
  > Your palm, still carrying the chill of the night rain, comes down a beat ahead of her, pinning the slender wrist bone just as she moves to push the drawer shut. Through the thin linen envelope, the pads of your fingers distinctly feel the wax seal underneath—not yet fully hardened, its edge pressing sharp against your skin.
  > Erin's pulse gives a violent jump beneath your palm. Before she even looks up, her other hand instinctively snatches the patrol ledger off the desk to cover the envelope, only for her elbow to knock over the inkwell. Dark blue ink spreads across the tabletop, yet she pays no mind to wiping it, snapping her chin up to glare at you: "Get your paws off! Since when are official documents in the Vice-Captain's office yours to touch?"
  > Brave as the words sound, the thumb she usually keeps resting on her sword's crossguard is rubbing rapidly back and forth, and her eyes dart past your shoulder toward the crack of the unlatched door. Just then, the crisp clack of iron-shod boots belonging to the night-watch patrol rings out from the flagstones at the far end of the corridor, marching steadily closer toward the duty room. Color drains from Erin's face; the wrist she had been trying to wrench free abruptly jerks inward instead, ice-cold fingertips clamping onto your cuff to yank you half a step into the shadow behind the folding screen, her voice dropping to a razor-thin whisper with the first hint of a tremor: "...Don't make a sound."
- **Core Mechanism Differences**:
  1. **Physical Presence, Unclaimed Will**: Fully renders the sensation of pinning her wrist and feeling the wax seal, yet adds zero unauthorized spoken lines for the player and leaves internal judgment entirely to the user.
  2. **Four-Beat Progression Without Padding**: Pinning the wrist and feeling the wax seal (Beat 1) → snatching the ledger, knocking over the inkwell, pulling rank while rubbing her crossguard (Beat 2) → patrol boots approaching down the hall, grabbing your cuff and pulling you behind the screen (Beat 3) → stopping pressed close behind the screen at the exact instant the guards are about to pass the doorway (Beat 4 cliffhanger cut).

## 5. Turn Presentation Format, Action Prompts, and Branch Controls

### Turn Layout and Voice Isolation

Each formal turn reply consists strictly of the following three parts in order:

1. **First-Line Turn Marker**: Write the turn number, in-story time, and current location on the first line in the story's output language, e.g., `📖 Turn 12 · Dusk · Harbor Warehouse`.
2. **Continuous Story Prose**: Use narrative paragraphs whose voice is governed by the work's style and perspective. **Assistant persona, kaomoji, semantic block headings, and out-of-character notes are permitted only in the bottom interaction area and must never bleed into the story prose**.
3. **Bottom Divider and Interaction Area**: Separate from the prose with a horizontal rule, placing `💡 Action Prompts` and any necessary out-of-character status tables.

### Context-Hooked `💡 Action Prompts`

After each formal turn of prose (except opening orientation, pure out-of-character setting adjustments, or error notices), display a three-column table titled `💡 Action Prompts` (`Option | Action | Key Details`) offering 3 to 4 candidate actions. After the table in Turn 1, add one sentence reminding the user that they can enter an option number, combine or modify options, freely type actions and dialogue, or at any time request setting changes, fast-forwards, fact corrections, rollbacks, character switches, or restarts.

**Strictly forbid generating generic one-size-fits-all templates like "gently comfort her / sternly interrogate her / turn and walk away"**; every prompt must hook directly onto concrete objects, openings, or environmental pressures that just appeared in the prose. Contrasting examples for `💡 Action Prompts` following the positive scene above:

- **Generic Template Counterexample (Hollow Three-Choice Disconnected from Live Details)**:
  - Option 1: Gently comfort her and tell her you will keep her secret.
  - Option 2: Sternly interrogate her and demand she confess the contents of the letter at once.
  - Option 3: Shake off her hand, walk out of the room, and report her to the Captain.
- **High-Tension Positive Example Hooked onto Live Openings**:

| Option | Action | Key Details |
|---|---|---|
| 1 | Use the cramped space behind the screen to pin her against the corner wall, brush your thumb across the wax seal, and murmur by her ear: "If you don't want the guards outside hearing a commotion, you have ten seconds to give me the short version." | Exploits the brief window while the patrol passes and close physical pressure to force the truth out; may provoke outraged defiance or reluctant compromise |
| 2 | The instant her full attention locks onto the bootsteps outside and her grip slackens, slip the envelope straight out of her hand into your coat while calmly blocking the gap in the screen for her: "Once you've thought up an excuse, come to my quarters after midnight to get it back." | Secures the letter as physical evidence while doing her a favor, locking the initiative in your hands and shifting the pressure of a midnight visit onto her |
| 3 | Lift the cuff stained by that pool of blue ink and shake it gently, waiting until the footsteps fade outside before drawling smoothly: "The Vice-Captain secretly contacting outsiders in the middle of the night and ruining a subordinate's uniform—how do you plan to pay for my silence?" | Sidesteps a direct political accusation in favor of playful extortion to test her bottom line and tradable leverage |

### Setting Adjustments, Fact Corrections, and Rollback/Restart

| User Out-of-Character Command | Response and Handling |
|---|---|
| Adjust persistent settings | Display changed fields in a compact `✅ Settings Updated` table, taking effect from the current or next turn; if the user temporarily enters a command in another language, still respond in the selected story output language |
| Correct facts | Adopt the user's latest explicit correction, re-derive character knowledge, relationships, objects, and background states directly affected by that fact (syncing the corresponding entries in `work/roleplay/notes.md`), briefly summarize the correction scope under `✅ Fact Corrected`, and continue |
| Roll back to a specified turn or point in time | Locate the matching turn marker and prose state in conversation history (if the user's description could match multiple turns, list the turn markers and let the user choose), layer on any facts the user asks to keep, and continue generating prose from the next turn number |
| Switch character or restart | Reuse still-valid original-work world baselines and character voiceprint profiles in `work/roleplay/notes.md`, and establish a new branch per "Opening Orientation and Quick Entry" |
