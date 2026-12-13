# Batteries ~~Not~~ Included

**Find out what’s missing before you wrap it.** Milo unwraps a red train on Christmas morning. He flips the switch. Nothing happens. The box has no batteries, and the stores are closed. Rewind to Christmas Eve to see Holly, Scout and Gizmo catch the problem. Then [build the track with Bob](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#bob).

[Try the public app](https://batteries-not-included.batteries-not-included.workers.dev/batteries/) · [How does it work?](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#story) · [Check real products](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#products)

## Quickstart prompt for your agent

Copy this prompt into a coding agent that can run a local development server.

```text
Set up Batteries Not Included and show me the Christmas morning demo.

1. Reuse my existing checkout or clone https://github.com/sriverag/batteries-not-included.git.
   Read README.md and use Node.js 22.14+ with npm. Run npm ci and npm run build.
2. Start npm run dev on a free local port (default 5182). Leave it running.
   Give me the URLs for /batteries/ and /batteries/#story.
3. Open the app if you have a browser. Run “Check this gift” for Milo’s red
   toy train with a $45 budget. Show how Holly finds a match, Gizmo checks
   the manual and Scout adds four AA batteries. Confirm $38 + $6 = $44,
   with $1 left. Choose “Add to packing list” and verify “Ready to wrap”.
4. Choose “Build the track with Bob”. Walk through the three diagrams
   and choose “Finish”. Try /batteries/#bob for a direct demo link.
5. Check that the red train film, three Bot clips and technical walkthrough
   are available. Tell me what you verified and flag anything you couldn’t test.

Use simulation only. Keep credentials out of chat, files and browser code.
If I later request live setup, follow the 1Password section in README.md
and the setup prompts in docs/bots/. Use npm run bot and let me enter
the Environment ID at the terminal. Ask before spending Bot credits, sending
email or enabling a schedule. Keep checkout simulated.
```

For instructions to paste directly into private Grok Bots, use [Holly](docs/bots/holly.txt), [Gizmo](docs/bots/gizmo.txt), [Scout](docs/bots/scout.txt) and [Bob](docs/bots/bob.txt).

## Watch the demo

[The red train](https://batteries-not-included.batteries-not-included.workers.dev/batteries/films/red-train.mp4) runs 1 minute and 22 seconds. The family has a $45 budget. Holly suggests a $38 train to go with Milo’s wooden track. Scout asks Gizmo to check the instructions, then adds the missing $6 pack of four AAs for approval. The total comes to $44.

| Film | Run time | What it shows |
| --- | --- | --- |
| [Holly](https://batteries-not-included.batteries-not-included.workers.dev/batteries/films/holly.mp4) | 0:15 | Pairing a gift with a past purchase |
| [Gizmo](https://batteries-not-included.batteries-not-included.workers.dev/batteries/films/gizmo.mp4) | 0:15 | Finding the battery size and count in the manual |
| [Scout](https://batteries-not-included.batteries-not-included.workers.dev/batteries/films/scout.mp4) | 0:15 | Checking the budget and getting approval |
| [Technical walkthrough](https://batteries-not-included.batteries-not-included.workers.dev/batteries/films/setup.mp4) | 1:12 | Configuring private Grok Bots, webhook routines, 1Password Environments, `op run` and the reply tunnel |

The [film library](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#story) includes playback controls, English captions and MP4 downloads. The Christmas story uses a fictional train and simulated shopping. The technical walkthrough illustrates the private host with masked example values. All five films play without Bot credits or a login.

## Quickstart

Use Node.js 22.14+ and npm. The replay and gift simulation work without accounts, keys or credits.

```sh
git clone https://github.com/sriverag/batteries-not-included.git
cd batteries-not-included
npm ci
npm run dev
```

Open [the app](http://127.0.0.1:5182/batteries/) and select **How does it work?** to open the [film library](http://127.0.0.1:5182/batteries/#story). Select a title to play, then choose **Try the red train** to follow along. Set `PORT` if 5182 is busy.

## Try the demo

| Screen | What to try |
| --- | --- |
| Demo gifts | Start with Milo’s red train and the default $45 budget. Choose **Check this gift**, review the recommendations, then choose **Add to packing list**. Choose **Build the track with Bob** for a three-step illustrated guide. |
| Gift team | Explore a separate shopping example with a helmet and an IKEA locomotive. Confirm a size, approve Scout’s cart and see what Gizmo finds. |
| [Maya’s coffee maker receipt](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#coffee) | See why a frother pairs with the coffee maker. Check the cost of the gift with batteries, review Scout’s sample cart and try the simulated checkout. |
| Real products | Compare the LILLABO train and AAA batteries, [iPhone 18 Pro and wall adapter](https://batteries-not-included.batteries-not-included.workers.dev/batteries/?gift=apple#products), Polaroid Flip and i-Type film, STRÅLA lights and AA batteries, or the [PRODUKT milk frother and AA batteries](https://batteries-not-included.batteries-not-included.workers.dev/batteries/?gift=produkt#products). Stock is online only. |
| Fake Store | Select electronics, review the prices, then confirm a practice cart. Open a product from the receipt to prepare a Gizmo lookup. |
| Manual search | With the live host connected, enter a public manufacturer URL or a model description. Check the required items, notes and sources. Reuse or forget saved evidence in this browser. |

All spending, inventory comparisons in the story and checkout decisions are simulated. Fake Store uses its [products and carts API](https://fakestoreapi.com/docs) with a fictional user and the selected product IDs. No shopping account, payment or shipping details are involved. The Christmas story uses a separate catalog because Fake Store doesn’t carry the featured gifts.

## Explore the separate Gift team example

The IKEA LILLABO in this example uses two AAA cells. The fictional red train in the film takes four AAs. Open the [public gift team](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#team). This replay uses sample receipts, so the recording can show each decision without opening a private inbox, contacting a Bot or charging a card.

1. Choose **Ask Holly**. Confirm the helmet size and choose **Ask Scout**.
2. Review the $34.98 cart, select **Confirm checkout**, then **Ask Gizmo**.
3. Leave the batteries unchecked and select **Send missing items to Scout**. The $9.99 four-pack covers the two cells needed and leaves two spares.
4. Confirm the battery cart. Open **View Receipt** for the $44.97 combined total. **Finish order** shows the receipt alongside each Bot’s recommendation.

## Walk through a real IKEA example

1. On the [public product page](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#products), choose **Toy train**, set a $25 budget, and choose **Check budget**. The gift and the compatible four-pack have separate store links. The app recalculates if you already own two suitable batteries.
2. For a live run, start the private host as described below. Select **Use live Grok Bots → Continue on this computer** on the same machine. The link carries only a catalog ID, dollar budget and ownership choice. The host fetches fresh prices. You can also [start on the host](http://127.0.0.1:5182/batteries/?gift=lillabo&budget=25&owned=0#products).
3. Select **Verify with Gizmo** to research the exact model. When the answer arrives, the app checks the reference, IKEA source and required batteries. Review the answer and choose **Send to Scout**. This uses two live Bot requests in total. The server blocks missing, out-of-stock, over-budget or stale selections.
4. Review Scout’s selections before choosing **Confirm checkout**. The app checks each ID against the approved list. A four-pack supplies the two required batteries and leaves two spares. There is no retailer login or actual order.

The [1Password for Agents](https://1password.com/blog/1password-for-ai-agents) integration supports separate, user-approved website sign-ins. This demo uses the 1Password CLI and Environments for webhook authentication. It never requests a store password.

## How the Grok Bots collaborate in Gift team

1. **Holly** looks for complementary gifts in fictional purchase history. A bicycle and a light suggest a helmet. A missing record is a reason to ask about ownership and fit.
2. **Scout** receives the approved items and compares in-stock offers. In this example, the $19.99 helmet is sold out. A $24.99 helmet and a $9.99 train make a $34.98 cart. The shopper confirms it.
3. **Gizmo** checks the exact product against manufacturer sources. [IKEA’s LILLABO listing](https://www.ikea.com/us/en/p/lillabo-battery-operated-locomotive-10433423/) recommends two LADDA HR03 AAA 1.2 V rechargeable batteries sold separately. The [instructions](https://www.ikea.com/us/en/manuals/lillabo-battery-operated-locomotive__AA-2118019-2-100.pdf) provide safety information. The family can pack compatible batteries from home.

4. **Scout** compares battery offers when you choose **Send missing items to Scout**. This works with a saved manual, a fresh lookup or local replay. The team demo uses illustrative prices throughout.

The host coordinates each handoff and validates the returned references and offers. A [Grok Bot webhook](https://docs.grok.com/grok-bot/routine-triggers) acknowledges the request. Each routine then sends its answer to a single-use HTTPS address. The browser reads that same job in the background. A timeout never automatically starts a second paid job. Live requests consume Grok Bot credits.

## Build with Bob

The [red train guide](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#bob) is a free replay. Lay out Milo’s track, connect the ends and check the loop. Select **Demo manual · Page 2 · Figure 2** on the second step to see the matching drawing in the [three-page demo manual](public/batteries/manuals/red-train.pdf). This fictional set is separate from the IKEA locomotive.

On a private host with Bob connected, open **Manual search → IKEA LACK · assembly → Find the manual**. Compare the finished guide with [IKEA’s instructions for article 304.499.08](https://www.ikea.com/us/en/assembly_instructions/lack-side-table-white__AA-2606712-1-100.pdf#page=1). You can also enter another public model or manufacturer link.

Each instruction links to the source Gizmo cited for that step. Compatible PDF viewers jump to the cited page. Several steps can share a page and name different panels. When only a section, figure or printed page is available, Bob shows that label and opens the document. After **Finish**, expand **Manual sources by step** to see all the citations together.

1. Gizmo returns the shopping list first. When it finds a complete, low-risk assembly sequence, it adds one cited `ASSEMBLY` line per step, in order. A missing accessory or an “assembly required” label alone is insufficient. Manuals with more than 12 steps go to the original instructions.
2. The private host checks the reference and source links, then sends Bob only the product name, cited steps, short reference and a fresh one-use return address. **This automatic handoff can use one additional Grok Bot request per manual lookup.** It works even if there is nothing to buy.
3. Bob writes one plain-language instruction and two part labels per step. The app checks step order and count and draws a schematic using one of six built-in actions. Use the linked manufacturer manual for exact placement, dimensions and warnings. Expand **Gizmo’s manual note** to compare a step with the original finding.
4. Leave the guide open while it arrives. Completed guides are saved alongside their manuals in this browser when storage is available. Reopen a saved guide without spending credits. If a guide fails validation, the shopping list and original instructions remain available.

## Connect live Grok Bots with 1Password Developer Tools

1. Create private [Grok Bots](https://docs.grok.com/grok-bot/bots). Give each its setup instructions once, from [Holly](docs/bots/holly.txt), [Scout](docs/bots/scout.txt), [Gizmo](docs/bots/gizmo.txt) and optionally [Bob](docs/bots/bob.txt). For an existing Gizmo routine use the [in-place update](docs/bots/update-gizmo.txt) to preserve its webhook. Check that each has one active incoming webhook routine and that the Bot can POST its reply from its cloud computer.
2. In the desktop app, copy each routine’s URL and raw secret into a dedicated [1Password Environment](https://www.1password.dev/environments). Keep the values out of source control and browser configuration.

| Bot | Webhook URL | Raw key |
| --- | --- | --- |
| Holly | `GROK_BOT_HOLLY_URL` | `GROK_BOT_HOLLY_KEY` |
| Scout | `GROK_BOT_SCOUT_URL` | `GROK_BOT_SCOUT_KEY` |
| Gizmo | `GROK_BOT_BATTERIES_URL` | `GROK_BOT_BATTERIES_KEY` |
| Bob · Assembly guide | `GROK_BOT_STARRY_URL` | `GROK_BOT_STARRY_KEY` |

Bob keeps the original `STARRY` credential names and `starry` webhook request type. Existing connections need no changes.

3. Install the [1Password CLI](https://www.1password.dev/cli) and [cloudflared](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/). Stop the development server, then run the following in the project folder.

```sh
npm run build
npm run bot
```

Enter only the environment ID at the prompt. The launcher runs [`op run --environment`](https://www.1password.dev/cli/reference/commands/run) and keeps the Bot webhook pairs, optional AgentMail and Stripe settings and basic runtime settings. A separate xAI API key is unnecessary. Open **1Password** in the header to see which credentials loaded without displaying values. Restart after changing the Environment. In **Gift team**, select **Live Grok Bots** and ask Holly.

The shopping app listens on loopback. A temporary Cloudflare Quick Tunnel exposes only a separate reply receiver. The tunnel process gets no Bot keys. Addresses use 256 random bits, accept a single matching text answer and expire after 15 minutes. At startup the host sends a synthetic reply through the tunnel and checks that it returned to this receiver before enabling live calls. This check uses no Grok Bot credits. If it fails, check `cloudflared` and the network, restart the launcher, and reload the page. Check Grok Bot chat for an earlier request before sending another.

Open the private app’s **1Password** panel to run a fresh check. Look for **Reply tunnel verified**. The host also tests the return path immediately before each paid webhook. If that test fails, it skips dispatch. A connection can still drop while a Bot is working. Restarting creates a new reply address, so an old request cannot return through the new tunnel. The app never retries paid jobs automatically.

Use only fictional history and public product details. The browser stores up to 20 sourced manual answers locally, keyed by product. This saves repeated searches without retraining a model. Review sources before shopping. Server memory, including pending jobs, resets when you restart.

For an existing Scout installation that displays only offer IDs in private chat, use the [in-place routine edit](docs/bots/update-scout.txt) once. It requests a readable shopping summary in chat while retaining the exact single-line reply the app checks.

## Give Holly a demo inbox

Holly can use fictional receipts from a dedicated [AgentMail](https://docs.agentmail.to/messages) inbox. For [web research](#research-a-gift-from-a-receipt), the private host sends one product name and a budget. The bicycle demonstration uses a separate set of sample baskets. The public app has no mailbox access.

1. Add `AGENTMAIL_API_KEY` and `AGENTMAIL_INBOX` to the same 1Password Environment. Use a dedicated `@agentmail.to` address with message read and send access. Alternatively, put just the inbox address in the ignored file `.agentmail-inbox` in the project root.
2. Set `BNI_ENV_ID` to the 1Password environment ID and run the following from the project directory. The seed command sends a $149 bicycle receipt and a $12 bike light receipt to that same inbox. It checks for existing demo orders before sending.

```sh
op run --environment "$BNI_ENV_ID" -- npm run mail:seed
npm run bot -- "$BNI_ENV_ID"
```

3. Open the [local gift team](http://127.0.0.1:5182/batteries/#team) and select **Live Grok Bots**. The host checks messages with the [`bni-demo` label](https://docs.agentmail.to/labels) every 30 seconds while the purchase history is open. Only matching, self-addressed demo receipts count. Email text, addresses, message IDs and API keys stay out of the Bot request.
4. Choose **Ask Holly** for one paid request. The two receipts let Holly skip the light. Four of five fictional bike orders included a helmet. Confirm need and fit to add one to Scout’s basket. A missing receipt alone cannot establish need.

### Mix shopping receipts with everyday mail

After the two bicycle receipts, you can send eight more fictional messages to the same dedicated inbox.

```sh
op run --environment "$BNI_ENV_ID" -- npm run mail:seed -- --daily
```

In **Gift team → Live Grok Bots**, refresh the receipts. You should see four purchases and six skipped messages. The wooden track and railway bridge unlock a local red train suggestion and a link to the film. A phone bill, electricity bill, subscription summary, library reminder, grocery receipt and pickup notice stay out of Holly’s request. The bicycle example and its schedule remain separate from web research. Repeating the seed command skips examples already sent.

### Research a gift from a receipt

Open [Holly’s private gift research](http://127.0.0.1:5182/batteries/#ideas) or choose **Gift team → Research gifts from receipts**. Start the private host with AgentMail configured as above. For an existing Holly, send [the web research update](docs/bots/update-holly.txt) once in her private chat. Confirm that she can browse public sites. The webhook stays the same.

Use any eligible purchase already in the demo inbox. To send a new fictional receipt to that same inbox, choose a product name. No code or Bot edits are needed when the item changes.

```sh
op run --environment "$BNI_ENV_ID" -- npm run mail:seed -- --item "Espresso grinder"
npm run bot -- "$BNI_ENV_ID"
```

1. **Choose one purchase** and set a whole-dollar budget. The private host shows up to 12 product names from verified, self-addressed `bni-demo` receipts. It recognizes the demo receipt format and separate `Product: …` or `Item: …` lines in receipt or order confirmation previews. It skips bills and unrelated mail. Use fictional product names only. Avoid personal details in the item field.
2. **Ask Holly** uses one Bot request. The host sends the chosen product name and budget, without the email body, buyer, order number, other purchases or preset gifts. Holly searches public product pages. Her choice can vary. A separate pairing link means she found a page explicitly pairing the products. Otherwise the suggestion is based on how the products work together. Neither provides a measured co-purchase rate.
3. **Review the source** and check ownership. The app flags obvious duplicate names from the same receipt list. If Holly returns `NONE`, the app shows her reason. A product outside the local catalog opens **Check with Gizmo** with its source prefilled. Review it before submitting another paid request.
4. **Check prices & extras** opens the matching product when the URL is in the catalog. The IKEA frother and train support Gizmo verification and a Scout cart. Each live Bot request uses credits. Checkout stays simulated. The timer for the separate bicycle demo never sends purchases for web research.

### Try the coffee maker example

The [public coffee demo](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#coffee) uses a sample receipt and fictional baskets. Choose **Check the frother & batteries → Check budget → Review Scout’s sample cart → Confirm simulated checkout**. This version uses public IKEA prices and spends no Bot credits.

For a live search, `op run --environment "$BNI_ENV_ID" -- npm run mail:seed -- --coffee` adds a fictional $49 coffee maker receipt once. Select **Coffee maker** in the private research screen. To try a specific product regardless of what Holly discovers, open [the private frother page](http://127.0.0.1:5182/batteries/?gift=produkt#products). Choose **Verify with Gizmo → Send to Scout → Confirm checkout**.

[IKEA’s PRODUKT listing](https://www.ikea.com/us/en/p/produkt-milk-frother-black-30301167/) calls for two AA cells sold separately. The [LADDA four-pack](https://www.ikea.com/us/en/p/ladda-rechargeable-battery-hr06-aa-1-2v-00509814/) leaves two spares. Check the ownership box if you already have batteries.

The **Before the first latte** checklist gives general installation tips. [IKEA’s leaflet](https://www.ikea.com/us/en/manuals/produkt-milk-frother-black__AA-2347759-1-100.pdf) covers safety and disposal. It has no illustrated installation sequence for Bob to reproduce.

### Schedule Holly

In **Gift team → Live Grok Bots → Schedule Holly**, choose an interval from one minute to 24 hours and select **Start schedule**. The private Node server checks AgentMail at that interval, even after you close the browser. Keep the computer awake and the host and reply tunnel running. **Stop schedule** or restart the host to stop the timer. It starts off each session.

The first check records a baseline. Only new qualifying receipt combinations trigger the **Frequently gifted together** routine. Each automatic request uses Bot credits, with at most two distinct combinations per host session. The open page also refreshes the purchase preview every 30 seconds without dispatching jobs. Select **Review Holly’s suggestion** to use a matching result without calling Holly twice. Scout still waits for your approval.

To demonstrate duplicate prevention, start the schedule with the two receipts present. Run `op run --environment "$BNI_ENV_ID" -- npm run mail:seed -- --helmet` in another terminal. This sends a third fictional receipt. On the next scheduled check, Holly should skip the helmet. Only the bicycle, bike light and helmet receipts affect the scheduled routine. Arbitrary inbox messages cannot add products or trigger purchases.

## Try Stripe Checkout in a sandbox

The public demo finishes locally. On the private host, add a Stripe **test** secret as `STRIPE_SECRET_KEY` to the 1Password Environment and restart the host. The server accepts test keys only. Enable [Link for Checkout](https://docs.stripe.com/payments/link/checkout-link) in the sandbox’s payment method settings if you want eligible customers to see Link.

At **Ready to wrap**, the app sends the selected gifts to the private host. The server sets prices from the catalog, creates a Stripe-hosted test session and checks its identity, amount, currency and payment status on return. The browser stores only a temporary order reference and selection flags. A test payment never orders from a retailer. The tests simulate Stripe responses, including cancellation and mismatched totals.

## Verify and deploy

```sh
npm run build
npm test
npm run check:logs
npx playwright install chromium
npm run test:e2e
```

The tests use mocked Bot answers and store responses. For installed Chrome, use `CHROME_CHANNEL=chrome npm run test:e2e`.

For a public Cloudflare Worker, sign in with Wrangler and deploy the built assets.

```sh
npx wrangler@4 login
npm run deploy
```

The public Worker serves the web app, allowlisted product lookups and simulated Fake Store carts. It has no Bot keys or paid dispatch routes. Run the private host for live Grok Bot calls. The two deployments are independent.
