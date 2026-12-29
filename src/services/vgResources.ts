import type { TrustedResource } from '../shared/vgTypes.ts';

interface CatalogEntry extends TrustedResource {
  keywords: string[];
}

// Fixed allowlist of trusted free documentation and learning resources.
// AI must NEVER generate, invent, or edit URLs — resources come strictly from this list.
export const TRUSTED_FREE_RESOURCES: CatalogEntry[] = [
  {
    title: 'MDN HTML Guide',
    url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content',
    provider: 'MDN Web Docs',
    keywords: ['html', 'semantic', 'accessibility', 'forms', 'markup'],
  },
  {
    title: 'MDN CSS Guide',
    url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Styling_basics',
    provider: 'MDN Web Docs',
    keywords: ['css', 'flexbox', 'grid', 'responsive', 'styling', 'tailwind', 'layout'],
  },
  {
    title: 'JavaScript Guide',
    url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide',
    provider: 'MDN Web Docs',
    keywords: ['javascript', 'js', 'es6', 'async', 'promises', 'dom', 'closure', 'event loop'],
  },
  {
    title: 'TypeScript Handbook',
    url: 'https://www.typescriptlang.org/docs/handbook/intro.html',
    provider: 'TypeScript',
    keywords: ['typescript', 'ts', 'types', 'generics', 'interfaces'],
  },
  {
    title: 'React Official Learn Guide',
    url: 'https://react.dev/learn',
    provider: 'React',
    keywords: ['react', 'jsx', 'hooks', 'component', 'frontend framework', 'state'],
  },
  {
    title: 'Node.js Official Learning Docs',
    url: 'https://nodejs.org/en/learn/getting-started/introduction-to-nodejs',
    provider: 'Node.js',
    keywords: ['node.js', 'nodejs', 'node', 'backend framework', 'event loop'],
  },
  {
    title: 'Express.js Routing & Guide',
    url: 'https://expressjs.com/en/starter/installing.html',
    provider: 'Express',
    keywords: ['express', 'middleware', 'rest', 'backend', 'api'],
  },
  {
    title: 'MDN HTTP & REST Overview',
    url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview',
    provider: 'MDN Web Docs',
    keywords: ['http', 'rest api', 'rest apis', 'restful', 'status code', 'cors', 'api'],
  },
  {
    title: 'SQLBolt Interactive SQL Lessons',
    url: 'https://sqlbolt.com/',
    provider: 'SQLBolt',
    keywords: ['sql', 'join', 'group by', 'database', 'databases', 'query'],
  },
  {
    title: 'PostgreSQL Official Tutorial',
    url: 'https://www.postgresql.org/docs/current/tutorial.html',
    provider: 'PostgreSQL',
    keywords: ['postgresql', 'postgres', 'database design', 'schema', 'index', 'indexing'],
  },
  {
    title: 'Pro Git Book (Free)',
    url: 'https://git-scm.com/book/en/v2',
    provider: 'Git',
    keywords: ['git', 'github', 'branch', 'version control', 'pull request'],
  },
  {
    title: 'Docker Get Started Guide',
    url: 'https://docs.docker.com/get-started/',
    provider: 'Docker',
    keywords: ['docker', 'container', 'containers', 'deployment', 'dockerfile', 'ci/cd'],
  },
  {
    title: 'OWASP Authentication Cheat Sheet',
    url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html',
    provider: 'OWASP',
    keywords: ['auth', 'authentication', 'jwt', 'oauth', 'security', 'password', 'session'],
  },
  {
    title: 'Vitest Guide',
    url: 'https://vitest.dev/guide/',
    provider: 'Vitest',
    keywords: ['vitest', 'testing', 'unit test', 'integration test', 'jest', 'test'],
  },
  {
    title: 'pytest Official Docs',
    url: 'https://docs.pytest.org/en/stable/getting-started.html',
    provider: 'pytest',
    keywords: ['pytest', 'python testing'],
  },
  {
    title: 'FastAPI Official Tutorial',
    url: 'https://fastapi.tiangolo.com/tutorial/',
    provider: 'FastAPI',
    keywords: ['fastapi', 'python api', 'mlops', 'model deployment'],
  },
  {
    title: 'Python Official Tutorial',
    url: 'https://docs.python.org/3/tutorial/',
    provider: 'Python',
    keywords: ['python', 'scripting', 'data structures'],
  },
  {
    title: 'pandas Getting Started',
    url: 'https://pandas.pydata.org/docs/getting_started/index.html',
    provider: 'pandas',
    keywords: ['pandas', 'dataframe', 'data cleaning', 'etl', 'wrangling', 'data processing'],
  },
  {
    title: 'NumPy Quickstart',
    url: 'https://numpy.org/doc/stable/user/quickstart.html',
    provider: 'NumPy',
    keywords: ['numpy', 'array', 'linear algebra'],
  },
  {
    title: 'Matplotlib Tutorials',
    url: 'https://matplotlib.org/stable/tutorials/index.html',
    provider: 'Matplotlib',
    keywords: ['matplotlib', 'seaborn', 'visualization', 'chart', 'plotting'],
  },
  {
    title: 'scikit-learn User Guide',
    url: 'https://scikit-learn.org/stable/user_guide.html',
    provider: 'scikit-learn',
    keywords: ['machine learning', 'scikit-learn', 'sklearn', 'classification', 'regression', 'feature engineering'],
  },
  {
    title: 'PyTorch Official Tutorials',
    url: 'https://pytorch.org/tutorials/',
    provider: 'PyTorch',
    keywords: ['pytorch', 'deep learning', 'neural network', 'transformer', 'nlp', 'computer vision'],
  },
  {
    title: 'Kaggle Learn Free Micro-Courses',
    url: 'https://www.kaggle.com/learn',
    provider: 'Kaggle',
    keywords: ['statistics', 'ml', 'data analyst', 'reporting', 'storytelling', 'notebook', 'jupyter'],
  },
  {
    title: 'Google Sheets Training Center',
    url: 'https://support.google.com/a/users/answer/9282959',
    provider: 'Google',
    keywords: ['excel', 'spreadsheet', 'spreadsheets', 'google sheets', 'pivot'],
  },
  {
    title: 'Redis Official Docs',
    url: 'https://redis.io/docs/latest/',
    provider: 'Redis',
    keywords: ['redis', 'caching', 'cache', 'queue', 'queues'],
  },
];

export function matchTrustedResources(
  topic: string,
  max = 2,
): { resources: TrustedResource[]; search_phrase?: string } {
  const lower = topic.toLowerCase();

  const scored = TRUSTED_FREE_RESOURCES.map((entry) => {
    let score = 0;
    for (const kw of entry.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (re.test(lower)) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }
    return { entry, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, max);

  if (scored.length === 0) {
    const cleanTopic = topic.replace(/https?:\/\/\S+/gi, '').trim();
    return {
      resources: [],
      search_phrase: `${cleanTopic} official free documentation tutorial`,
    };
  }

  return {
    resources: scored.map(({ entry }) => ({
      title: entry.title,
      url: entry.url,
      provider: entry.provider,
    })),
  };
}

export function stripUrls(text: string): string {
  return text.replace(/https?:\/\/\S+/gi, '').replace(/\s{2,}/g, ' ').trim();
}
