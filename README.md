# Lova

A small wallet app: how much money I have, what came in and where it went.
It's a plain HTML/CSS/JS web app that you can install on your iPhone home screen.

- **Wallet**: the balance, one-tap buttons for jobs (a tap adds today's shift), and the latest entries.
- **Piggy bank (Kasica)**: a second account. Putting money in is an expense category, so it leaves
  the wallet and lands in the piggy bank. It can be taken out again. It can have one savings goal
  (name, amount, optional date) that shows how much is left and how much to put aside.
  Settings → **Add a piggy bank** makes more of them, each with its own name, icon, color, balance
  and goal. Deleting one puts its money back into the wallet.
- **Calendar**: shifts in the color of their job, a dot for days with expenses.
- **Analysis**: in and out per month and per year, and expenses or income by category.
- **Settings**: the balance, piggy banks, jobs, categories, appearance, language, backups.

## Files
| File | What it does |
| --- | --- |
| `index.html`, `style.css` | The page and its look |
| `app.js` | The app |
| `i18n.js` | All texts (Bosnian and English) |
| `icons.js` | The icons (from Lucide) |
| `migrate.js` | Reads jobs and shifts from the timer app this used to be |
| `service-worker.js` | Offline support and updates |
| `worker/` | The old reminder server of the timer app. No longer used by the app |

## Run it on your PC
```powershell
python -m http.server 8765
```
Then open http://localhost:8765.

## Updating the app
GitHub Pages publishes the `main` branch. On every release, bump `APP_VERSION` in `app.js` and
`VERSION` in `service-worker.js` (they must match). The installed app updates itself the next time
it is opened online.

## Your data
- Everything is saved in the browser's local storage on that device only. There is no account and no server.
- **Back it up now and then:** Settings → **Export JSON** (on the iPhone, choose "Save to Files").
  **Import JSON** restores it. A backup from the old timer app also works: it adds the shifts you don't have yet.
- Export CSV opens in Excel or Google Sheets.
- Deleting the home-screen app deletes its data.
- The data of the old timer app stays on the phone untouched, under its own key (`session-timer.v1`).
