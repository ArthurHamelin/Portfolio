# Spec 24 — Splash screen and loading skeletons

> Status: **validated by Arthur on 2026-12-24 with the V2 plan (decision 95; written on 2026-12-21).** Written from his message of 2026-12-21: “Pense à faire dans la V1 et à l’inclure dans la V2 un skeleton pendant le chargement de la scène et des éléments afin de gagner du temps de chargement et l’EcoIndex”. The V1 thread implements it; this spec and the mockup V2 (page “Chargement”) give the look and the rules. Items marked **Recommendation (V2)** are this spec’s own choices.

## Final need
The home page opens on a splash screen that leaves as soon as the boat scene is there; elsewhere a quiet drawing holds the place of what loads, so nothing jumps.

## Splash screen of the home page (Must, Arthur 2027-01-01, decision 148)
- **Arthur’s words: “add a splash screen while loading instead of the skeletons of the start”.** It replaces the still scene of decision 115 (the port and the moored boat), which is gone.
- **He then asked for more (“can’t you do better, and with an animation”, 2027-01-01):** the screen tells a short story instead of holding still.
- **The opening, 1.6 s:** an empty sea of four swells that roll at their own pace; the boat sails in from the left, pitching, with its wake; the letters of the name come out of the water one by one behind it, throwing drops, then float; meanwhile the sun comes up behind the name; at night, the crescent moon of the scene rises above it. It ends on the name and the boat side by side on the waterline. Boards `Chargement`, `ChargementSombre`, `ChargementMobile`.
- **Always the right typeface:** the letters of the name are drawn from the outlines of Chewy, not written, because the splash screen is painted before any font has come. The font of the titles is preloaded, and the page waits for it as it waits for the scene, within the same limit.
- **The way out, 0.65 s:** once the opening is over and the scene has drawn its first frame, the boat sails on to the right, the sky clears and the sea falls with the name, on a scene already there.
- **It never holds the site:** it leaves 3 s after the page is ready if the scene has not drawn, and 7 s after the first paint if no script comes (style sheet alone). Without JavaScript it does not show.
- The style sheet plays it all, by transforms and opacity only, from the first paint: no script and no image.
- **Where:** each time the home page is loaded, in both languages. A change of page has its own wave, which now waits for the scene too when it leads to the home page. The other pages have no splash screen.
- **Reduced motion:** the name and the boat are there from the start, still, and the screen leaves at once.
- **Accessibility and search:** the splash screen is hidden from assistive technologies; the live region of the scene says “Loading the scene…”, and the whole page is in the HTML under it.
- If the scene cannot start, its box keeps the colours of the sky and the sea; the name, the links and the step list work. “Naviguer” stays a pale pill out of the tab order, and is not shown without JavaScript.

## What gets a skeleton (Must)
- The tools and “about” sections hydrate at the first interaction, and nothing is rendered late behind grey shapes yet.
- **The parts below the first screen** that the V1 thread chooses to render late (**Recommendation (V2):** tools, projects, interests, recommendations, publications; their measure decides). Each keeps its real title and wave line; its cards are grey shapes of the final size.
- **The private area** (Spec 21): tables and counts while the database answers, which is where a wait can really last.

## What never is a skeleton (Must)
- The name, the role, the hero sentence and the contact actions: real text in the first HTML (largest paint, SEO).
- **The step list of the path** (Spec 06): it stays in the HTML as today. It is the content search engines read, and what a visitor without JavaScript keeps.
- Structured data, titles of sections, the header and the footer.

## Look (Must)
- Shapes drawn with the tokens of the design system (the elevated surface and the border colour), same radius as the thing they stand for: a card for a card, a pill for a button, lines for text (the last one shorter). No grain or noise (rejected by Arthur, Spec 12), no gradient sweep.
- **Recommendation (V2):** one slow breath of opacity on the shapes (CSS only, 1.6 s), none under “reduce motion” or with the accessibility panel’s motion switch on (Spec 13).
- **No layout shift:** a skeleton has exactly the box of what replaces it, at every width. The CLS budget of Spec 18 is unchanged and tested with slow loading.
- The swap is a fade of 150 ms, instant under “reduce motion”.

## Behaviour (Must)
- Skeletons and the splash screen are HTML and CSS of the first response: no script draws them, no image is requested for them. Budget: 2 KB compressed at most for all of them.
- A region that loads carries `aria-busy="true"` and one visually hidden status (“Chargement…” / “Loading…”); the shapes are hidden from assistive technologies. The status is removed with the skeleton.
- A late part renders when it nears the viewport, or at once when an anchor or the menu points to it, so that a link never lands on a skeleton.

## Measure (Must)
The pull request that adds them gives, before and after, on the landing page: nodes in the first HTML, EcoIndex score and grade, total blocking time, largest contentful paint and layout shift (same method as decision 57). A skeleton that gains nothing is removed.

## Acceptance criteria
- While the engine is held, the splash screen hides the home page, boat and name whole from 320 to 1920 px; once it draws, the screen leaves on the scene (Playwright).
- The splash screen leaves by itself when the engine fails and when no script comes.
- With JavaScript off, the name and the step list show at once; no shape stays grey forever in a part that could not load without script: such a part shows its content in the HTML instead.
- Budgets of Spec 18 met, EcoIndex not worse than before.
- axe finds nothing; the status is announced once per region.

## Dependencies
Specs 04, 06, 12, 13, 18, 21.
