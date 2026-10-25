import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

// ES modules setup
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// GraphQL query
const buildQuery = () => `
  query ($username: String!, $from: DateTime!,$to: DateTime!) {
    user(login: $username) {
      contributionsCollection(from: $from, to:$to) {
        totalRepositoriesWithContributedCommits
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
        commitContributionsByRepository(maxRepositories: 7) {
          repository {
            name
          }
          contributions(first: 100) {
            totalCount
            nodes {
              occurredAt
              commitCount
            }
          }
        }
      }
    }
  }
`;

app.get('/api/stats', async (req, res) => {
  const { username, from, to } = req.query;

  if (!username || !from || !to) {
    return res.status(400).json({ error: 'Missing required parameters' });
  }

  if (!GITHUB_TOKEN) {
    return res.status(500).json({ error: 'GITHUB_TOKEN is not configured on the server' });
  }

  try {
    const response = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GITHUB_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: buildQuery(),
        variables: { username, from, to },
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        error: data?.message || `GitHub API request failed (HTTP ${response.status})`,
      });
    }

    if (data?.errors?.length) {
      return res.status(400).json({ error: data.errors[0]?.message || 'GitHub GraphQL request failed' });
    }

    if (data?.data?.user === null) {
      return res.status(404).json({ error: 'GitHub user not found' });
    }

    const contributions = data?.data?.user?.contributionsCollection;
    if (!contributions) {
      return res.status(502).json({ error: 'GitHub API returned an invalid response' });
    }

    res.json(contributions);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running: http://localhost:${PORT}`);
});
