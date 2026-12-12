# Batteries ~~Not~~ Included

**Find out what’s missing before you wrap it.** Three Grok Bots help a family pick a thoughtful present, compare offers and check the box contents. The surprise on Christmas morning should be the train going around the tree.

[Try the public app](https://batteries-not-included.batteries-not-included.workers.dev/batteries/) · [Watch the Christmas demo](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#story) · [Check real products](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#products)

## Quickstart

Use Node.js 22.14+ and npm. The replay and gift simulation work without accounts, keys or credits.

```sh
git clone https://github.com/sriverag/batteries-not-included.git
cd batteries-not-included
npm ci
npm run dev
```

Open [the app](http://127.0.0.1:5182/batteries/) and select **Watch the Christmas demo**. The [24-second replay](http://127.0.0.1:5182/batteries/#story) has pause, replay and chapter controls. With reduced motion enabled, press Play to begin. Set `PORT` if 5182 is busy.

## Try the demo

| Screen | What to try |
| --- | --- |
| Gift team | Start a local replay. Confirm the family needs a helmet and knows the size. Approve Scout’s simulated cart, then see what Gizmo finds. Restart with “Helmet already purchased” to skip the duplicate. |
| Demo gifts | Set a $40 budget for the fictional $38 train. Four AAs bring it to $44. Mark them as already at home, pack the gift, then choose **Send to Purchaser**. |
| Real products | Compare the price of a gift with the price of getting it working. The server checks eight fixed US listings for four gift and accessory pairs. Stock is online only. |
| Fake Store | Select electronics, review the prices, then confirm a practice cart. Open a product from the receipt to prepare a Gizmo lookup. |
| Manual search | With the live host connected, enter a public manufacturer URL or a model description. Check the required items, notes and sources. Reuse or forget saved evidence in this browser. |

All spending, inventory comparisons in the story and checkout decisions are simulated. Fake Store uses its [products and carts API](https://fakestoreapi.com/docs) with a fictional user and the selected product IDs. No shopping account, payment or shipping details are involved. The Christmas story uses a separate catalog because Fake Store doesn’t carry the featured gifts.

## Walk through a real IKEA example

1. On the [public product page](https://batteries-not-included.batteries-not-included.workers.dev/batteries/#products), choose **Toy train**, set a $25 budget, and choose **Check budget**. The gift and the compatible four-pack have separate store links. The app recalculates if you already own two suitable batteries.
2. For a live run, start the private host as described below. Select **Use live Grok Bots → Continue on this computer** on the same machine. The link carries only a catalog ID, dollar budget and ownership choice. The host fetches fresh prices. You can also [start on the host](http://127.0.0.1:5182/batteries/?gift=lillabo&budget=25&owned=0#products).
3. Select **Verify with Gizmo** to research the exact model. When the answer arrives, the app checks the reference, IKEA source and required batteries. Review the answer and choose **Send to Scout**. This uses two live Bot requests in total. The server blocks missing, out-of-stock, over-budget or stale selections.
4. Review Scout’s selections before choosing **Confirm mock checkout**. The app checks each ID against the approved list. A four-pack supplies the two required batteries and leaves two spares. There is no retailer login or actual order.

The [1Password for Agents](https://1password.com/blog/1password-for-ai-agents) integration supports separate, user-approved website sign-ins. This demo uses the 1Password CLI and Environments for webhook authentication. It never requests a store password.

## How the Grok Bots collaborate

1. **Holly** looks for complementary gifts in fictional purchase history. A bicycle and a light suggest a helmet. A missing record is a reason to ask about ownership and fit.
2. **Scout** receives the approved items and compares in-stock offers. In the story, the $19.99 helmet is sold out. A $24.99 helmet and a $9.99 train make a $34.98 mock cart. The shopper confirms it.
3. **Gizmo** checks the exact product against manufacturer sources. [IKEA’s LILLABO listing](https://www.ikea.com/us/en/p/lillabo-battery-operated-locomotive-10433423/) recommends two LADDA HR03 AAA 1.2 V rechargeable batteries sold separately. The [instructions](https://www.ikea.com/us/en/manuals/lillabo-battery-operated-locomotive__AA-2118019-2-100.pdf) provide safety information. The family can pack compatible batteries from home.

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

Enter only the environment ID at the prompt. The launcher runs [`op run --environment`](https://www.1password.dev/cli/reference/commands/run) and keeps only the six webhook variables and basic runtime settings. A separate xAI API key is unnecessary. Open **1Password** in the header to see which credentials loaded without displaying values. In **Gift team**, select **Live Grok Bots** and ask Holly.

The shopping app listens on loopback. A temporary Cloudflare Quick Tunnel exposes only a separate reply receiver. The tunnel process gets no Bot keys. Addresses use 256 random bits, accept a single matching text answer and expire after 15 minutes. Stop the process to close the tunnel. If it fails to start, check `cloudflared`, networking and port availability, then restart. The app disables live calls while the receiver is unavailable.

Use only fictional history and public product details. The browser stores up to 20 sourced manual answers locally, keyed by product. This saves repeated searches without retraining a model. Review sources before shopping. Server memory, including pending jobs, resets when you restart.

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
