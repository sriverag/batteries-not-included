# Batteries ~~Not~~ Included

**Find out what’s missing before you wrap it.** Milo unwraps a red train on Christmas morning. He flips the switch. Nothing happens. The box has no batteries, and the stores are closed. Rewind to Christmas Eve to see how three Grok Bots could have caught the problem.

[Try the public app](https://batteries-not-included.batteries-not-included.workers.dev/batteries/) · [How does it work?](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#story) · [Check real products](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#products)

## Watch the demo

[The red train](https://batteries-not-included.batteries-not-included.workers.dev/batteries/films/red-train.mp4) runs 1 minute and 22 seconds. The family has a $45 budget. Holly suggests a $38 train to go with Milo’s wooden track. Scout asks Gizmo to check the instructions, then adds the missing $6 pack of four AAs for approval. The total comes to $44.

| Film | Run time | What it shows |
| --- | --- | --- |
| [Holly](https://batteries-not-included.batteries-not-included.workers.dev/batteries/films/holly.mp4) | 0:15 | Pairing a gift with a past purchase |
| [Gizmo](https://batteries-not-included.batteries-not-included.workers.dev/batteries/films/gizmo.mp4) | 0:15 | Finding the battery size and count in the manual |
| [Scout](https://batteries-not-included.batteries-not-included.workers.dev/batteries/films/scout.mp4) | 0:15 | Checking the budget and getting approval |
| [Technical walkthrough](https://batteries-not-included.batteries-not-included.workers.dev/batteries/films/setup.mp4) | 1:12 | Configuring private Grok Bots, webhook routines, 1Password Environments, `op run` and the reply tunnel |

The [film library](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#story) includes playback controls, English captions and MP4 downloads. The films use original illustrations, a locally synthesized voice (Kokoro), and an original score. The Christmas story uses a fictional train and simulated shopping. The technical walkthrough illustrates the private host with masked example values. All five films play without Bot credits or a login.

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
| Demo gifts | Start with Milo’s red train and the default $45 budget. Choose **Check this gift**, review all three recommendations, then choose **Add to packing list**. Try the “already have this” option to skip the batteries. |
| Gift team | Explore a separate shopping example with a helmet and an IKEA locomotive. Confirm a size, approve Scout’s cart and see what Gizmo finds. |
| Real products | Compare the LILLABO train and AAA batteries, [iPhone 18 Pro and wall adapter](https://batteries-not-included.batteries-not-included.workers.dev/batteries/?gift=apple#products), Polaroid Flip and i-Type film, or STRÅLA lights and AA batteries. The server checks eight US listings. Stock is online only. |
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

## Connect live Grok Bots with 1Password Developer Tools

1. Create three private [Grok Bots](https://docs.grok.com/grok-bot/bots). Give each its setup instructions once, from [Holly](docs/bots/holly.txt), [Scout](docs/bots/scout.txt) and [Gizmo](docs/bots/gizmo.txt). Check that each has one active incoming webhook routine and that the Bot can POST its reply from its cloud computer.
2. In the desktop app, copy each routine’s URL and raw secret into a dedicated [1Password Environment](https://www.1password.dev/environments). Keep the values out of source control and browser configuration.

| Bot | Webhook URL | Raw key |
| --- | --- | --- |
| Holly | `GROK_BOT_HOLLY_URL` | `GROK_BOT_HOLLY_KEY` |
| Scout | `GROK_BOT_SCOUT_URL` | `GROK_BOT_SCOUT_KEY` |
| Gizmo | `GROK_BOT_BATTERIES_URL` | `GROK_BOT_BATTERIES_KEY` |

3. Install the [1Password CLI](https://www.1password.dev/cli) and [cloudflared](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/). Stop the development server, then run the following in the project folder.

```sh
npm run build
npm run bot
```

Enter only the environment ID at the prompt. The launcher runs [`op run --environment`](https://www.1password.dev/cli/reference/commands/run) and keeps only the six webhook variables, optional AgentMail settings and basic runtime settings. A separate xAI API key is unnecessary. Open **1Password** in the header to see which credentials loaded without displaying values. In **Gift team**, select **Live Grok Bots** and ask Holly.

The shopping app listens on loopback. A temporary Cloudflare Quick Tunnel exposes only a separate reply receiver. The tunnel process gets no Bot keys. Addresses use 256 random bits, accept a single matching text answer and expire after 15 minutes. Stop the process to close the tunnel. If it fails to start, check `cloudflared`, networking and port availability, then restart. The app disables live calls while the receiver is unavailable.

Use only fictional history and public product details. The browser stores up to 20 sourced manual answers locally, keyed by product. This saves repeated searches without retraining a model. Review sources before shopping. Server memory, including pending jobs, resets when you restart.

For an existing Scout installation that displays only offer IDs in private chat, use the [in-place routine edit](docs/bots/update-scout.txt) once. It requests a readable shopping summary in chat while retaining the exact single-line reply the app checks.

## Give Holly a demo inbox

Holly can use two fictional receipts from a dedicated [AgentMail](https://docs.agentmail.to/messages) inbox. The private host reads the inbox and gives Holly purchase names and counts from fictional shopping baskets. The public app uses sample purchases.

1. Add `AGENTMAIL_API_KEY` and `AGENTMAIL_INBOX` to the same 1Password Environment. Use a dedicated `@agentmail.to` address with message read and send access. Alternatively, put just the inbox address in the ignored file `.agentmail-inbox` in the project root.
2. Set `BNI_ENV_ID` to the 1Password environment ID and run the following from the project directory. The seed command sends a $149 bicycle receipt and a $12 bike light receipt to that same inbox. It checks for existing demo orders before sending.

```sh
op run --environment "$BNI_ENV_ID" -- npm run mail:seed
npm run bot -- "$BNI_ENV_ID"
```

3. Open the [local gift team](http://127.0.0.1:5182/batteries/#team) and select **Live Grok Bots**. The host checks messages with the [`bni-demo` label](https://docs.agentmail.to/labels) every 30 seconds while the purchase history is open. Only matching, self-addressed demo receipts count. Email text, addresses, message IDs and API keys stay out of the Bot request.
4. Choose **Ask Holly** for one paid request. The two receipts let Holly skip the light. Four of five fictional bike orders included a helmet. Confirm need and fit to add one to Scout’s basket. A missing receipt alone cannot establish need.

### Schedule Holly

In **Gift team → Live Grok Bots → Schedule Holly**, choose an interval from one minute to 24 hours and select **Start schedule**. The private Node server checks AgentMail at that interval, even after you close the browser. Keep the computer awake and the host and reply tunnel running. **Stop schedule** or restart the host to stop the timer. It starts off each session.

The first check records a baseline. Only new qualifying receipt combinations trigger the **Frequently gifted together** routine. Each automatic request uses Bot credits, with at most two distinct combinations per host session. The open page also refreshes the purchase preview every 30 seconds without dispatching jobs. Select **Review Holly’s suggestion** to use a matching result without calling Holly twice. Scout still waits for your approval.

To demonstrate duplicate prevention, start the schedule with the two receipts present. Run `op run --environment "$BNI_ENV_ID" -- npm run mail:seed -- --helmet` in another terminal. This sends a third fictional receipt. On the next scheduled check, Holly should skip the helmet. This demo recognizes only the labeled bicycle, bike light and helmet receipts. Arbitrary inbox messages cannot add products or trigger purchases.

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
