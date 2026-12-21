<p align="center">
  <img src="docs/banner.jpg" alt="Anna's Habit Tracker: glass panels on a lime and fuchsia gradient, showing the Today and Sleep screens" width="100%">
</p>

<p align="center">
  <a href="https://george-coroi.github.io/Anna-s-Habit-Tracker/"><b>Open the tracker</b></a>
  &nbsp;/&nbsp; Free &nbsp;/&nbsp; No install &nbsp;/&nbsp; No build step &nbsp;/&nbsp; Works offline
</p>

A habit and sleep tracker for iPhone, in Apple's Liquid Glass style. Add it to your Home Screen and it opens full screen like an app. Everything is saved on the phone itself.

## What it does

| Tab | What you get |
| --- | --- |
| **Today** | Habits to build, ticked off each day, with a ring for the day's progress, a streak and the last seven days for each one. Habits to cut back on have a counter: tap + each time it happens. Use the arrows to fill in an earlier day. |
| **Month** | One table for the month: a row for each habit and each sleep goal, a square for every day. Then the analytics: each part on its own and all of them together. |
| **Sleep** | Log each night: your sleep score and time asleep from Apple Health, the bedtime and wake time you planned, and the times you actually went to sleep and woke up. It works out how many minutes early or late you were. |
| **Settings** | Colours, light or dark, your sleep goals, your habit lists, and backups. |

### Habits to build

Not every habit is daily. Each one can be:

- every day
- on set days, such as Monday, Wednesday and Friday
- a number of times a week, on any days
- a number of times a month, on any days
- every few days, counted from a start date

A missed day only counts against a habit that was due that day. Weekly and monthly habits are judged on the total.

### Habits to cut back on

These are things you want to do less, such as scrolling late at night or snacking. Each one has a daily limit (0 means aim for none). The Month tab shows:

- weekly totals for the last eight weeks
- whether it is **reducing**, **increasing** or **holding steady**, comparing the last four weeks with the four before
- the days in a row you stayed within the limit

### Sleep

Time asleep is typed in from Apple Health. It is never worked out from your bedtime and wake time, because time in bed is not time asleep.

There are three sleep goals: bedtime, wake time and hours asleep. Each night gets a plan, filled in from your goals and changeable for that night. The weekly view shows:

- average score and average time asleep, against the week before
- average bedtime and wake time, and how many minutes early or late you were against the plan
- how often each goal was hit, and how often all three were hit together
- a chart of hours asleep against the goal, and one of how early or late each bedtime and wake time was
- weekly averages for the last eight weeks

A time counts as hit within 15 minutes of the plan (5, 10 or 30 in Settings). Hours count as hit when you are no more than that many minutes under the goal.

<p align="center">
  <img src="docs/screen-today.jpg" alt="The Today tab: a progress ring and the list of habits due today" width="30%">
  <img src="docs/screen-month.jpg" alt="The month table: a row for each habit and sleep goal, a square for each day" width="30%">
  <img src="docs/screen-cut.jpg" alt="Cutting back: weekly totals with a Reducing badge" width="30%">
</p>
<p align="center">
  <img src="docs/screen-sleep.jpg" alt="The Sleep tab: last night's score, time asleep, and minutes early or late" width="30%">
  <img src="docs/screen-week.jpg" alt="Weekly sleep stats: averages and goals hit" width="30%">
</p>

## Add it to your iPhone

1. Open the link above in **Safari**.
2. Tap the **Share** button, then **Add to Home Screen**.
3. Open it from the Home Screen. It runs full screen and works without signal.

The layout is built for the iPhone 14 Pro Max (430 by 932 points) and fits around the Dynamic Island and the Home indicator. It also works on other phones and on a computer.

To try it with made-up data first: Settings > Load sample data.

## The look

The ground is the vivid grainy gradient from [Orbit](https://github.com/george-coroi/study-log)'s Swiss look: lime, fuchsia and plum, with a fine film grain. Panels are clear glass that keeps the colour behind it, with a rim that catches the light at the top left and bottom right. The tab bar floats above the bottom edge. Type is Apple's own (SF Pro on Apple devices). There are five colour themes (Night, Sunset, Mint, Ember and Sakura), each in light and dark.

## Speed

There is no framework and no build step: one HTML file, one stylesheet and one script, about 120 KB before compression. A tap redraws only what changed, so glass panels that did not change are not redrawn. Lighthouse (mobile, iPhone 14 Pro Max screen): Performance 99, Accessibility 100, Best practices 100, SEO 100.

## Your data

- Everything stays in your browser on that device. Nothing is sent anywhere.
- Settings > Export a backup saves a `.json` file. Restore from a backup loads it on another device.
- Clearing Safari's website data deletes it, so export a backup now and then.

## Run your own copy

Put the files in a public GitHub repository, then Settings > Pages > Deploy from a branch > `main`, folder `/ (root)`. There is nothing to build or configure.

## Files

| File | What it is |
| --- | --- |
| `index.html` | the page |
| `styles.css` | the Liquid Glass look: colours, glass, type and layout |
| `app.js` | everything else: habits, sleep, the month table, analytics and storage |
| `sw.js` | the offline cache |
| `manifest.webmanifest`, `icons/` | the Home Screen icon and app name |
| `tests/logic.test.js` | checks the sleep and cutting-back maths: `node tests/logic.test.js` (needs Playwright) |
| `docs/` | the pictures on this page |
