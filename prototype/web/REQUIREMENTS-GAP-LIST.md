# Requirements gap list: the owner's requirements versus the prototype

Written on 2026-11-17 by Agent 00 at the owner's request ("jo cheezein missing hain jo maine identify ki hain, woh sab batao; main next session mein agent se banwaunga"). It collects every requirement the owner stated in this series of sessions and says, honestly, what exists, what was seen in a rendered browser, and what is missing. The owner's rules in `CONTEXT_CHECKPOINT.md` and decision L-31 in the decision register still bind.

Status words: BUILT AND SEEN (built, and seen in rendered browser captures by the agent and by Agent 00), BUILT NOT SEEN (code exists, nobody has looked at it rendered), PARTIAL, NOT BUILT. "Seen" means frames and timings from headless Chrome on the owner's laptop (Intel Iris Xe). Nobody (agent or Agent 00) has watched the motion live; only the owner can judge the feel of the motion.

## 0. Why the result is still short of the requirements (honest causes)

1. Agents cannot watch motion. They judge from still frames and frame-time numbers, and the in-app browser pane is tiny. Easing, rhythm and "feel" are therefore the part most likely to miss the owner's standard. The owner's own live review in Chrome is the real quality gate.
2. The reference is a studio site made by artists with modelled 3D assets, custom shaders and tooling. This prototype generates every 3D object in code (no downloads were approved), which has a ceiling: the gold, paper, velvet, satin, rose and a human figure look best with a real studio light map, real textures and modelled assets (see section 5).
3. Run 1 was briefed by Agent 00 with mistakes (diya and marigold objects, objects pushed and scattered by the cursor, a bright orange palette). The owner rejected it. Runs 2 and 3 fixed most of that, but the owner's top priorities were not yet checked side by side against the reference.
4. The work was done as a few very large agent runs (each about 0.8 to 1 million tokens). They were interrupted by usage limits three times and once stopped by the owner, so the "build one page, show it, take input" loop moved slowly.
5. Only the Home page, part 1, exists. The "redesign the whole reference site for invitations" request covers many more pages (section 3).

## 1. The owner's top priorities (2026-11-16 and 2026-11-17)

| # | Requirement (owner's words, translated) | Status | What is missing or doubtful |
|---|---|---|---|
| 1 | Website opening effect: the site name as a 3D glowing animation in premium rich colours as soon as the site opens | BUILT AND SEEN | The word parts between "Invitation" and "Hub" (the camera does not literally pass through the letters); loading can stall about 0.4 s under the counter (QA-42); the opening is 3.9 s even on repeat visits (a shorter repeat version is only a recommendation). |
| 2 | Scroll-down hero animations that match the reference | PARTIAL | Four scroll-scrubbed heroes exist, but hero 2 is being replaced by the story (section 2). Reference behaviours not built: card bending with scroll speed, a ribbon running across sections; partial: the 200 px wheel cap, the "keep scrolling" overscroll gesture (ours is a scroll zone). Mid-flight frames between heroes are still fairly empty (QA-15). No side-by-side reference-versus-ours review was made; two rows of the motion audit (10 and 14) are stale. |
| 3 | Transitions (section, menu, route) that match the reference | BUILT AND SEEN | The owner said many transitions did not match the reference. After run 3 the wipes are soft and sensible in frames, but nobody has compared them with the reference live. Open: no "loading" state for long route waits; the logo can sit on the old colour for a moment during a section wipe (QA-35). |
| 4 | Colour combination: "extraordinary premium", a visitor should decide to buy at first sight | TO BE REPLACED | The owner wants the combination changed (2026-11-17, L-32). The current "Maison" default (obsidian ground, ivory type and buttons, gold as metal, a distinct jewel colour per hero) and its Emerald and Ruby alternates are to be replaced through the research-based process in the master prompt, with live options for the owner to pick. |
| 5 | Transitions driven by the cursor and the background colours | BUILT AND SEEN | Wipes grow from the pointer; a cursor glow tints the background. Not measured: magnetic button pull and the studio light turning with the pointer. |
| 6 | Everything sharp, not faded | PARTIAL | Bloom, double grain and vignette were removed and antialiasing fixed (checked with 1:1 crops at pixel ratio 2). On a weak GPU the quality governor still turns bloom off and lowers the pixel ratio; the new story (section 2) was never checked for sharpness. |
| 7 | Premium materials: real gold, no yellow glow | PARTIAL | Gold and rose gold are now polished metal. Improved but not at a luxury standard: balloon, ring box, envelope body, pearls; the rose is a stand-in (QA-22). |
| 8 | Several unique hero sections | PARTIAL | Four heroes (name, invitation, rings and pearls, occasions); the second is being replaced. |
| 9 | A better logo and logo transition ("low quality") | BUILT AND SEEN | New wordmark and route-transition wordmark; the old glow blob was removed. Not re-judged by the owner. |
| 10 | No diya or other single-religion symbol on the main website only; nothing scattered or pushed (gather, orbit, bloom, open) | BUILT AND SEEN | Zero hits in a symbol search; no push physics. Templates keep their own symbols (owner's correction). |

## 2. Hero 2 as a story: phone, chat, link, template, person, function (owner, 2026-11-17)

The owner's request: a mobile phone interface with a WhatsApp-style chat; an invitation link arrives with a beautiful template; when the template opens the phone animates into the hands of a beautiful person; then the person, "by transport", enters the function; everything sharp, not faded.

Status of the whole story: BUILT NOT SEEN. The agent (run 4) was cut off by a usage limit right after its first successful build; nothing was viewed. Beats and what must be checked:

| Beat | Needs checking |
|---|---|
| 1 Phone | A premium 3D phone whose screen text is DOM aligned to the 3D screen (sharpness), polished frame, clean glass. |
| 2 Chat and link | Messenger-style chat (not the official logo), typing indicator, message and link preview card, all text from content files, English and Hindi. |
| 3 Template opens | An animated invitation template inside the phone: gate, names, date and venue placeholders, RSVP, faith-neutral example. |
| 4 Into their hands | A stylised faceless sculptural figure with a gold bangle; grip with thumbs on the bezel so the screen stays unoccluded. Honest risk: procedurally modelled hands and figures can look uncanny; the fallback is hands only plus a rim-lit silhouette. |
| 5 Transport | Built as a path of light and kept as a replaceable module. The owner has not said what "by transport" means (a path of light or a vehicle). |
| 6 Into the function | A luminous arch or doorway; a wipe into hero 3. |
| Fallbacks | 2D storyboard, static, reduced motion, context loss, Hindi, mobile 375 px: none verified for the story. |
| Legal | The chat imitates a messaging app's look: check the brand guidelines before launch. |

## 3. The whole reference site redesigned for invitations (owner, 2026-11-16)

The owner asked for the whole reference website to be redesigned, page by page, each page shown with suggestions before the next.

| Reference page | Invitation version | Status |
|---|---|---|
| Home | Home | PARTIAL: heroes, intro, featured templates list, footer and "keep scrolling" exist. Not built (reserved slots): the capabilities section with the guest-name phone, the "step into the celebration" scene, the closing call to action. From the homepage spec also not built: collections carousel, how it works (pinned five steps), customisation preview, guest personalisation (phones fanning out), gifts and blessings, gallery showcase, testimonials (only real ones; none exist), FAQ. |
| Projects | Templates marketplace and template detail | NOT BUILT (a stub page only, with the shared header, transitions and footer). |
| About | About and How it works | NOT BUILT (stub). |
| Labs | Playground: customise a card live | NOT BUILT. |
| Contact | Start, support and partner enquiry | NOT BUILT. |
| (route map) | Pricing, FAQ, category and occasion pages | NOT BUILT. Prices must come from admin; no invented numbers. |

Languages: English and Hindi work; Marathi, Gujarati, Bengali, Tamil and Telugu appear in the switcher by name but have no content. The Hindi is AI-written and needs a native review. All copy is placeholder.

## 4. Visual quality items still open (from the independent QA, 42 defects, 34 fixed and verified)

Improved but not luxury: mid-flight frames (QA-15), balloon (QA-20), ring box (QA-21), envelope body (QA-26, may disappear with the story), rose (QA-22). Partly fixed: the Hindi hero 2 headline wraps to three lines at 1440 px (QA-32), the logo can sit on the old colour during a section wipe (QA-35). Introduced by the QA run: the loading stall grew to about 0.4 s (QA-42; fix: pre-bake the smoothed letter geometry at build time). The full table is in the QA report in this folder.

## 5. Waiting on the owner

1. What "by transport" means: a path of light (assumed) or a vehicle.
2. Palette: the owner wants it changed; the next session proposes live options and the owner picks one.
3. Asset downloads are approved (L-32, 2026-11-17; nothing has been downloaded yet), under a licence check and a manifest. Candidates: the studio light map "Monochrome Studio 02" (Poly Haven), the paper texture "Paper 001" (ambientCG), later "Velour Velvet" and "Crepe Satin" (Poly Haven). Exact 1K file names and sizes must be confirmed on the sites before downloading. No CC0 rose model was found: commission a modeller or accept a CC-BY model after a licence check. The same applies to a real person model for the story; a licensed, rigged human model would need the owner's approval and a licence check.
4. A native reviewer for the Hindi copy; the other five launch languages need copy.
5. Whether to merge the session branch into `main` (the prototype is committed on the branch, not merged).

## 6. Technical and process gaps

- No real phone, Safari, Firefox, 120 Hz display, OS-level reduced-motion setting, cold-cache network test or screen reader test has been done.
- The prototype is not production code. The production stack in the architecture document is Next.js with client islands; the prototype uses plain three.js, while the interaction spec assumes React Three Fiber. Decide before Phase 5.
- It runs only on the owner's laptop (local dev server). Nothing is hosted, so nobody else can see it.
- Plugins installed by the owner: frontend-design, Design, audit-suite (plus Superdesign and Cloudflare). Whether the agents actually used these skills is not confirmed in their reports. No connector was installed: the Figma connector (part of the Design plugin) needs a sign-in and is not set up. The reference study notes only behaviour; there is no automatic side-by-side comparison tool.

## 7. Suggested order and method for the next session

1. Look at hero 2 (the story) rendered first; resume the stopped run or start a new one, and settle the "transport" meaning.
2. The owner reviews the site live in their own browser and gives short notes after each page: the motion feel is theirs to judge.
3. Do the approved asset downloads (section 5, L-32): they lift gold, paper, velvet, satin and the story figure the most. The full instruction set for the next build, with the requirements register, scoring and fix loop, is the master prompt in this folder.
4. Build in smaller runs, one page or one section per run: Home part 2, then the Templates marketplace and detail, About and How it works, Playground, Contact and Start, Pricing and FAQ.
5. Run a side-by-side check of transitions and scroll effects against the reference with the owner, and close the reference gaps that matter to them.
6. Do a real-device pass (a mid-range Android phone, an iPhone in Safari, Firefox, a 120 Hz display) before calling any hero finished.
7. Keep each run's cost in view: a maximum-effort run costs about 0.8 to 1 million tokens and can hit the five-hour usage limit; ask before each heavy run.
