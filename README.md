# GitHub Stats Viewer

A small dashboard for exploring a GitHub user's contribution history for a given year: totals, daily/monthly activity, weekday distribution, and a breakdown of commits by top repositories.

<p align="center">
  <img src="screenshot.webp" alt="GitHub Stats Viewer screenshot" width="800">
</p>

## Features

- Total contributions, daily average, and active-days ratio for the selected year
- Year navigation (arrows or keyboard left/right)
- Stacked bar chart of commits per day, split by top 5 repositories + "Other"
- Monthly activity bar chart
- Weekday distribution box plot (localized to the browser's language)
- Active vs. inactive days donut chart
- Remembers the last searched username in the browser

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file based on `.env.example` and add a GitHub personal access token:

   ```
   PORT=3000
   GITHUB_TOKEN=ghp_your_token_here
   ```

   The token needs the `read:user` scope to query the GitHub GraphQL API.

3. Start the server:

   ```bash
   npm run start
   ```

4. Open `http://localhost:3000` in your browser.

## Tech stack

- Node.js + Express (backend, proxies the GitHub GraphQL API)
- Vanilla JS + [Plotly.js](https://plotly.com/javascript/) (frontend charts)
