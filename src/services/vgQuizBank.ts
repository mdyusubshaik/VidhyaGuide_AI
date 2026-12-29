import type { QuizDifficulty, QuizQuestion, VgRole } from '../shared/vgTypes.ts';

export interface RawQuizCandidate {
  topic?: unknown;
  question?: unknown;
  options?: unknown;
  correct_index?: unknown;
  explanation?: unknown;
  difficulty?: unknown;
}

export function normalizeQuestionText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function shuffleQuestionOptions(q: QuizQuestion): QuizQuestion {
  const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correct_index }));
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
  }
  return {
    ...q,
    options: indexed.map((item) => item.text),
    correct_index: indexed.findIndex((item) => item.isCorrect),
  };
}

export function validateAndNormalizeQuestion(
  raw: RawQuizCandidate | null | undefined,
  fallbackTopic: string,
  difficulty: QuizDifficulty,
  source: 'ai' | 'fallback',
  id = 1,
): QuizQuestion | null {
  if (!raw || typeof raw !== 'object') return null;

  const question = typeof raw.question === 'string' ? raw.question.trim() : '';
  const explanation = typeof raw.explanation === 'string' ? raw.explanation.trim() : '';
  const topic =
    typeof raw.topic === 'string' && raw.topic.trim() ? raw.topic.trim() : fallbackTopic;

  if (question.length < 10 || explanation.length < 8) return null;
  if (!Array.isArray(raw.options) || raw.options.length !== 4) return null;

  const options = raw.options.map((o) => (typeof o === 'string' ? o.trim() : ''));
  if (options.some((o) => o.length === 0)) return null;

  // Ensure all 4 options are distinct (case-insensitive)
  const uniqueOpts = new Set(options.map((o) => o.toLowerCase()));
  if (uniqueOpts.size !== 4) return null;

  const correctIndexNum =
    typeof raw.correct_index === 'number'
      ? raw.correct_index
      : typeof raw.correct_index === 'string' && /^\d+$/.test(raw.correct_index.trim())
        ? Number(raw.correct_index.trim())
        : -1;

  if (!Number.isInteger(correctIndexNum) || correctIndexNum < 0 || correctIndexNum > 3) {
    return null;
  }

  return shuffleQuestionOptions({
    id,
    topic,
    question,
    options,
    correct_index: correctIndexNum,
    explanation,
    difficulty,
    source,
  });
}

interface BankEntry {
  role: VgRole;
  topic: string;
  difficulty: QuizDifficulty;
  question: string;
  options: [string, string, string, string];
  correct_index: 0 | 1 | 2 | 3;
  explanation: string;
}

// Built-in fallback bank (12 curated questions per role = 60 questions across easy, medium, and hard)
const FALLBACK_BANK: BankEntry[] = [
  // ===== FRONTEND =====
  {
    role: 'Frontend', topic: 'HTML', difficulty: 'easy',
    question: 'Which HTML element is best suited for the main navigation links of a site?',
    options: ['<nav>', '<div>', '<span>', '<aside>'], correct_index: 0,
    explanation: '<nav> is the semantic element that identifies major navigation links for browsers and screen readers.',
  },
  {
    role: 'Frontend', topic: 'HTML', difficulty: 'medium',
    question: 'Why should an image include a descriptive alt attribute?',
    options: ['It provides accessible fallback text and loads when the image fails', 'It compresses the image file automatically', 'It centers the image horizontally', 'It prevents right-click downloads'], correct_index: 0,
    explanation: 'The alt attribute is read by screen readers and displayed if the image fails to load.',
  },
  {
    role: 'Frontend', topic: 'CSS', difficulty: 'easy',
    question: 'Which CSS property controls the space between an element border and its inner content?',
    options: ['padding', 'margin', 'gap', 'outline'], correct_index: 0,
    explanation: 'Padding adds space inside the border around the content, while margin adds space outside the border.',
  },
  {
    role: 'Frontend', topic: 'CSS', difficulty: 'medium',
    question: 'In CSS Flexbox, what does justify-content: space-between do?',
    options: ['Places the first and last items at the edges and spaces the rest evenly', 'Stacks items vertically', 'Shrinks items to equal widths', 'Wraps items onto two lines'], correct_index: 0,
    explanation: 'space-between distributes free space evenly between flex items along the main axis.',
  },
  {
    role: 'Frontend', topic: 'JavaScript', difficulty: 'easy',
    question: 'What is the difference between === and == in JavaScript?',
    options: ['=== compares both value and type without coercion', '== compares only strings', '=== assigns a constant variable', 'There is no difference'], correct_index: 0,
    explanation: 'Strict equality (===) returns false if types differ, whereas == performs type coercion first.',
  },
  {
    role: 'Frontend', topic: 'JavaScript', difficulty: 'medium',
    question: 'What does Array.prototype.map return?',
    options: ['A new array containing the transformed elements', 'The modified original array', 'A single accumulated value', 'A boolean indicating all items matched'], correct_index: 0,
    explanation: 'map creates a new array of the same length with each element transformed by the callback.',
  },
  {
    role: 'Frontend', topic: 'JavaScript', difficulty: 'hard',
    question: 'In the JavaScript event loop, which queue runs first after the current call stack clears?',
    options: ['Microtask queue (Promise callbacks)', 'Macrotask queue (setTimeout)', 'Animation frame queue', 'Network I/O pool'], correct_index: 0,
    explanation: 'Microtasks such as resolved Promise .then handlers run before the next macrotask like setTimeout.',
  },
  {
    role: 'Frontend', topic: 'React', difficulty: 'easy',
    question: 'What triggers a React functional component to re-render?',
    options: ['Updating its state or receiving new props', 'Changing a regular local variable', 'Writing a comment in JSX', 'Adding a CSS file to the folder'], correct_index: 0,
    explanation: 'React schedules a re-render when state changes via its setter or when parent props change.',
  },
  {
    role: 'Frontend', topic: 'React', difficulty: 'medium',
    question: 'Why does React require a stable key prop on items inside a rendered list?',
    options: ['To match items accurately across updates and preserve state', 'To encrypt list values in the DOM', 'To apply CSS hover styles', 'To make the array read-only'], correct_index: 0,
    explanation: 'Stable keys let React reconcile added, removed, or reordered items without misapplying state.',
  },
  {
    role: 'Frontend', topic: 'React', difficulty: 'hard',
    question: 'When can returning a cleanup function from useEffect prevent bugs?',
    options: ['When cancelling subscriptions, timers, or stale fetch requests before re-run or unmount', 'When declaring initial state values', 'When formatting JSX strings', 'When passing static props downward'], correct_index: 0,
    explanation: 'Cleanup functions run before the effect re-executes or the component unmounts, preventing leaks and race conditions.',
  },
  {
    role: 'Frontend', topic: 'TypeScript', difficulty: 'medium',
    question: 'Why is unknown generally safer than any in TypeScript?',
    options: ['unknown forces type narrowing before using properties or methods', 'unknown automatically compiles to faster JavaScript', 'unknown skips all compile-time checks', 'unknown only allows numbers'], correct_index: 0,
    explanation: 'Unlike any, unknown disables unsafe operations until you verify the runtime type.',
  },
  {
    role: 'Frontend', topic: 'REST APIs', difficulty: 'hard',
    question: 'What browser mechanism controls whether frontend code can read a response from a different origin?',
    options: ['CORS (Cross-Origin Resource Sharing)', 'LocalStorage', 'DNS caching', 'CSS specificity'], correct_index: 0,
    explanation: 'CORS headers returned by the server tell the browser which origins are allowed to read the response.',
  },

  // ===== BACKEND =====
  {
    role: 'Backend', topic: 'REST APIs', difficulty: 'easy',
    question: 'Which HTTP status code indicates a newly created resource after a POST request?',
    options: ['201 Created', '404 Not Found', '302 Found', '500 Internal Server Error'], correct_index: 0,
    explanation: '201 Created signals that the request succeeded and created a new resource on the server.',
  },
  {
    role: 'Backend', topic: 'REST APIs', difficulty: 'medium',
    question: 'What is the key difference between HTTP PUT and PATCH?',
    options: ['PUT replaces the whole resource; PATCH applies a partial update', 'PATCH deletes a resource; PUT reads it', 'PUT only sends query strings', 'There is no semantic difference'], correct_index: 0,
    explanation: 'PUT is intended to replace the target representation completely, while PATCH updates specific fields.',
  },
  {
    role: 'Backend', topic: 'REST APIs', difficulty: 'hard',
    question: 'What makes an HTTP endpoint idempotent?',
    options: ['Repeating the same request leaves the server state identical to running it once', 'It never returns JSON', 'It skips authentication checks', 'It always executes in under 10 ms'], correct_index: 0,
    explanation: 'Idempotent operations like GET, PUT, and DELETE produce the same end state when retried.',
  },
  {
    role: 'Backend', topic: 'SQL', difficulty: 'easy',
    question: 'Which SQL clause filters rows before grouping occurs?',
    options: ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'], correct_index: 0,
    explanation: 'WHERE filters individual rows before GROUP BY aggregates them; HAVING filters grouped results.',
  },
  {
    role: 'Backend', topic: 'SQL', difficulty: 'medium',
    question: 'What does a LEFT JOIN return that an INNER JOIN omits?',
    options: ['All rows from the left table even when there is no match on the right', 'Only duplicate rows', 'Rows deleted from both tables', 'Sorted primary keys only'], correct_index: 0,
    explanation: 'LEFT JOIN keeps unmatched left-side rows and fills missing right-side columns with NULL.',
  },
  {
    role: 'Backend', topic: 'Database Design', difficulty: 'hard',
    question: 'What is a trade-off of adding too many indexes to a write-heavy SQL table?',
    options: ['Reads speed up, but INSERT/UPDATE/DELETE operations become slower and use more storage', 'Foreign keys stop working', 'SELECT queries stop returning NULL values', 'Transactions cannot roll back'], correct_index: 0,
    explanation: 'Every write must also maintain each index, increasing write latency and disk usage.',
  },
  {
    role: 'Backend', topic: 'Authentication & Security', difficulty: 'easy',
    question: 'Why must passwords be hashed instead of stored in plain text?',
    options: ['So a database leak does not immediately expose user passwords', 'To shrink the database by 90%', 'To allow emailing the original password back', 'To bypass HTTPS'], correct_index: 0,
    explanation: 'Slow salted hashing prevents attackers from reading passwords directly if the database is leaked.',
  },
  {
    role: 'Backend', topic: 'Authentication & Security', difficulty: 'medium',
    question: 'What is the main defense against SQL injection?',
    options: ['Parameterized queries / prepared statements', 'Minifying server code', 'Storing queries in localStorage', 'Using longer table names'], correct_index: 0,
    explanation: 'Parameterized queries separate SQL structure from untrusted user input values.',
  },
  {
    role: 'Backend', topic: 'Authentication & Security', difficulty: 'hard',
    question: 'Why should JWT signatures be verified on the server using a secret or public key?',
    options: ['Anyone can base64-decode and alter a JWT payload without a valid signature', 'JWT payloads are invisible to the browser', 'Without verification HTTP switches to GET', 'JWTs expire only on the client'], correct_index: 0,
    explanation: 'JWT payloads are encoded, not encrypted; signature verification proves the token was not tampered with.',
  },
  {
    role: 'Backend', topic: 'Git', difficulty: 'easy',
    question: 'Which Git command saves staged changes into a new snapshot in history?',
    options: ['git commit', 'git clone', 'git fetch', 'git status'], correct_index: 0,
    explanation: 'git commit records staged changes in the local repository history.',
  },
  {
    role: 'Backend', topic: 'Docker', difficulty: 'medium',
    question: 'What is the difference between a Docker image and a container?',
    options: ['An image is a read-only template; a container is a running instance of it', 'A container is stored on GitHub; an image runs CPU threads', 'They are identical terms', 'Images only run on Linux servers'], correct_index: 0,
    explanation: 'You can launch multiple isolated containers from the same immutable Docker image.',
  },
  {
    role: 'Backend', topic: 'Caching / Queues', difficulty: 'hard',
    question: 'What happens in a cache-aside pattern on a cache miss?',
    options: ['The app reads from the database, writes the result to cache, and returns it', 'The app deletes the database row', 'The app returns HTTP 500 immediately', 'The database pushes updates directly to browsers'], correct_index: 0,
    explanation: 'On a miss, the application fetches from the source of truth and populates the cache for subsequent reads.',
  },

  // ===== FULL STACK =====
  {
    role: 'Full Stack', topic: 'JavaScript / TypeScript', difficulty: 'easy',
    question: 'Which keyword declares a block-scoped variable whose reference cannot be reassigned?',
    options: ['const', 'var', 'function', 'global'], correct_index: 0,
    explanation: 'const is block-scoped and prevents reassigning the variable binding (though object contents remain mutable).',
  },
  {
    role: 'Full Stack', topic: 'JavaScript / TypeScript', difficulty: 'medium',
    question: 'What does async/await syntax simplify in JavaScript?',
    options: ['Writing asynchronous Promise-based code that reads sequentially', 'Running CPU-heavy loops on multiple cores', 'Removing the need for try/catch error handling', 'Compiling TypeScript to SQL'], correct_index: 0,
    explanation: 'async/await is syntactic sugar over Promises that improves readability for asynchronous flows.',
  },
  {
    role: 'Full Stack', topic: 'HTML & CSS', difficulty: 'easy',
    question: 'Which HTML attribute links a <label> element to a specific form <input>?',
    options: ['for matching the input id', 'name matching the input class', 'value matching the placeholder', 'href matching the form action'], correct_index: 0,
    explanation: 'Using htmlFor/for pointing to the input id improves accessibility and makes the label clickable.',
  },
  {
    role: 'Full Stack', topic: 'React / Frontend Framework', difficulty: 'easy',
    question: 'Which hook manages local component state in a React function component?',
    options: ['useState', 'useStyle', 'useRoute', 'useSchema'], correct_index: 0,
    explanation: 'useState returns the current state value and a setter function to trigger updates.',
  },
  {
    role: 'Full Stack', topic: 'React / Frontend Framework', difficulty: 'medium',
    question: 'How do you pass data from a parent React component down to a child component?',
    options: ['Through props', 'By reading the child DOM innerHTML', 'By editing package.json', 'With CSS variables only'], correct_index: 0,
    explanation: 'React follows one-way data flow where parents pass data and callbacks to children via props.',
  },
  {
    role: 'Full Stack', topic: 'Node.js / Backend Framework', difficulty: 'easy',
    question: 'What is Express middleware responsible for in a Node.js API?',
    options: ['Running code on incoming requests before sending a response or calling next()', 'Compiling React components in the browser', 'Creating SQL primary keys automatically', 'Formatting CSS grids'], correct_index: 0,
    explanation: 'Middleware functions handle tasks like JSON parsing, logging, authentication, and error handling.',
  },
  {
    role: 'Full Stack', topic: 'Node.js / Backend Framework', difficulty: 'hard',
    question: 'Why should API keys and database passwords stay in server environment variables instead of frontend bundles?',
    options: ['Anything shipped to the browser can be viewed and stolen by any user', 'Browsers cannot store strings longer than 16 characters', 'Vite refuses to bundle text files', 'Environment variables encrypt HTTP traffic'], correct_index: 0,
    explanation: 'Client bundles are public; keeping secrets on the server protects credentials from exposure.',
  },
  {
    role: 'Full Stack', topic: 'SQL / Databases', difficulty: 'medium',
    question: 'What enforces that every value in a foreign key column references an existing primary key row?',
    options: ['Referential integrity constraint', 'CSS cascade', 'JSON serialization', 'HTTP redirect'], correct_index: 0,
    explanation: 'A foreign key constraint prevents orphan records by ensuring referenced parent rows exist.',
  },
  {
    role: 'Full Stack', topic: 'REST APIs', difficulty: 'medium',
    question: 'Which HTTP status code properly indicates that a user is not authenticated?',
    options: ['401 Unauthorized', '200 OK', '204 No Content', '404 Not Found'], correct_index: 0,
    explanation: '401 signals missing or invalid authentication credentials (while 403 means authenticated but forbidden).',
  },
  {
    role: 'Full Stack', topic: 'Git', difficulty: 'medium',
    question: 'What is the purpose of creating a feature branch in Git?',
    options: ['To isolate new work without breaking the main branch until reviewed', 'To delete old commits automatically', 'To increase Node.js memory', 'To host static images'], correct_index: 0,
    explanation: 'Branches let developers test and review changes safely before merging into the main line.',
  },
  {
    role: 'Full Stack', topic: 'Authentication', difficulty: 'hard',
    question: 'Why is setting HttpOnly on a session cookie important for web security?',
    options: ['It prevents client-side JavaScript from reading the cookie during an XSS attack', 'It makes cookies expire immediately', 'It disables CORS headers', 'It stores the cookie on disk unencrypted'], correct_index: 0,
    explanation: 'HttpOnly cookies cannot be accessed via document.cookie, reducing session theft risk from XSS.',
  },
  {
    role: 'Full Stack', topic: 'Deployment / Docker', difficulty: 'hard',
    question: 'What is the main benefit of running a multi-stage Docker build for a web app?',
    options: ['Smaller, more secure final images without build tools or dev dependencies', 'It eliminates the need for tests', 'It guarantees zero runtime errors', 'It bypasses environment variables'], correct_index: 0,
    explanation: 'Multi-stage builds compile assets in a builder stage and copy only runtime output into the final image.',
  },

  // ===== DATA ANALYST =====
  {
    role: 'Data Analyst', topic: 'SQL', difficulty: 'easy',
    question: 'Which SQL function counts the number of rows matching a query?',
    options: ['COUNT(*)', 'SUM(*)', 'TOTAL()', 'ROWS()'], correct_index: 0,
    explanation: 'COUNT(*) returns the total row count in the filtered result set.',
  },
  {
    role: 'Data Analyst', topic: 'SQL', difficulty: 'medium',
    question: 'Which clause filters aggregated groups produced by GROUP BY?',
    options: ['HAVING', 'WHERE', 'DISTINCT', 'UNION'], correct_index: 0,
    explanation: 'HAVING applies conditions after aggregation, unlike WHERE which filters raw rows first.',
  },
  {
    role: 'Data Analyst', topic: 'SQL', difficulty: 'hard',
    question: 'What distinguishes a SQL window function from a standard GROUP BY aggregation?',
    options: ['Window functions compute across related rows while preserving each original row', 'Window functions delete NULL rows automatically', 'Window functions only work on strings', 'GROUP BY cannot compute averages'], correct_index: 0,
    explanation: 'Functions like ROW_NUMBER() or SUM() OVER (...) keep row-level detail intact.',
  },
  {
    role: 'Data Analyst', topic: 'Python', difficulty: 'easy',
    question: 'Which Python library provides the DataFrame structure for tabular analysis?',
    options: ['pandas', 'flask', 'pytest', 'sqlite3'], correct_index: 0,
    explanation: 'pandas DataFrames support filtering, grouping, joining, and cleaning tabular datasets.',
  },
  {
    role: 'Data Analyst', topic: 'Python', difficulty: 'medium',
    question: 'Which pandas method identifies missing (NaN) values in a DataFrame?',
    options: ['isna()', 'unique()', 'sort_values()', 'dtypes'], correct_index: 0,
    explanation: 'df.isna() returns a boolean mask highlighting missing entries (often combined with .sum()).',
  },
  {
    role: 'Data Analyst', topic: 'Excel / Spreadsheets', difficulty: 'easy',
    question: 'Which Excel tool summarizes large tables quickly by dragging fields into rows, columns, and values?',
    options: ['PivotTable', 'Spell Check', 'Freeze Panes', 'Page Break'], correct_index: 0,
    explanation: 'PivotTables aggregate, slice, and compare metrics across categories without manual formulas.',
  },
  {
    role: 'Data Analyst', topic: 'Data Visualization', difficulty: 'easy',
    question: 'Which chart type is best for showing a continuous trend over time?',
    options: ['Line chart', 'Pie chart', 'Radar chart', 'Venn diagram'], correct_index: 0,
    explanation: 'Line charts clearly highlight direction, slope, and spikes across ordered time intervals.',
  },
  {
    role: 'Data Analyst', topic: 'Data Visualization', difficulty: 'medium',
    question: 'When is a box plot more useful than a simple bar chart of averages?',
    options: ['When you need to inspect median, spread, skewness, and outliers', 'When plotting a single yes/no percentage', 'When displaying geographic coordinates', 'When listing raw customer emails'], correct_index: 0,
    explanation: 'Averages hide variance and outliers; box plots display quartiles and extreme values.',
  },
  {
    role: 'Data Analyst', topic: 'Statistics', difficulty: 'medium',
    question: 'When is the median usually preferred over the mean?',
    options: ['When the data is heavily skewed or contains extreme outliers', 'When every value is identical', 'When there are only two categories', 'When measuring correlation'], correct_index: 0,
    explanation: 'Extreme values pull the mean sharply, while the median stays centered on the typical value.',
  },
  {
    role: 'Data Analyst', topic: 'Statistics', difficulty: 'hard',
    question: 'What does a p-value less than 0.05 mean in a hypothesis test?',
    options: ['If the null hypothesis were true, observing data this extreme would occur under 5% of the time', 'There is a 95% chance the hypothesis is definitely true', 'The effect size is guaranteed to be huge', 'The sample has zero bias'], correct_index: 0,
    explanation: 'A p-value measures how surprising the observed result is under the null hypothesis, not effect size.',
  },
  {
    role: 'Data Analyst', topic: 'Data Cleaning', difficulty: 'medium',
    question: 'Why check for duplicate rows before computing revenue totals?',
    options: ['Duplicates inflate counts and sums, distorting reported metrics', 'Duplicates crash every chart library', 'SQL deletes duplicates automatically only on weekends', 'Duplicates turn integers into dates'], correct_index: 0,
    explanation: 'Duplicate transaction records double-count revenue and skew averages.',
  },
  {
    role: 'Data Analyst', topic: 'Reporting / Storytelling', difficulty: 'hard',
    question: 'Why should KPI dashboards always state the date range and denominator?',
    options: ['Percentages and totals are misleading without clear time window and population context', 'Colors render differently without dates', 'It hides missing data', 'It reduces file size'], correct_index: 0,
    explanation: 'Knowing the exact sample and timeframe lets stakeholders interpret trends accurately.',
  },

  // ===== ML ENGINEER =====
  {
    role: 'ML Engineer', topic: 'Python', difficulty: 'easy',
    question: 'Which Python library is the standard foundation for fast n-dimensional numerical arrays?',
    options: ['NumPy', 'BeautifulSoup', 'Requests', 'Pillow'], correct_index: 0,
    explanation: 'NumPy provides vectorized C-backed arrays used across scikit-learn, pandas, and PyTorch.',
  },
  {
    role: 'ML Engineer', topic: 'Machine Learning', difficulty: 'easy',
    question: 'Why do we split data into separate training and test sets?',
    options: ['To measure how well the model generalizes to unseen data', 'To double the number of samples', 'To delete duplicate labels', 'To speed up plotting'], correct_index: 0,
    explanation: 'Evaluating on held-out data checks generalization rather than memorization.',
  },
  {
    role: 'ML Engineer', topic: 'Machine Learning', difficulty: 'medium',
    question: 'What is overfitting?',
    options: ['A model fits training noise too closely and performs poorly on unseen data', 'A model cannot even learn the training data', 'A dataset has too many rows', 'A script runs out of memory'], correct_index: 0,
    explanation: 'Overfitting causes low training error paired with high validation/test error.',
  },
  {
    role: 'ML Engineer', topic: 'Machine Learning', difficulty: 'hard',
    question: 'How does data leakage ruin a machine learning evaluation?',
    options: ['Information unavailable at prediction time sneaks into training, inflating test scores artificially', 'It shrinks the training set to zero', 'It converts floats to integers', 'It prevents gradient descent from starting'], correct_index: 0,
    explanation: 'Scaling before splitting or using future target features leaks test knowledge into training.',
  },
  {
    role: 'ML Engineer', topic: 'Data Processing', difficulty: 'medium',
    question: 'Why should feature scalers like StandardScaler be fit ONLY on the training split?',
    options: ['Fitting on the full dataset leaks test distribution statistics into training', 'Test sets have no numbers', 'StandardScaler ignores training rows otherwise', 'It only works on 10 rows'], correct_index: 0,
    explanation: 'Compute mean/variance on training data, then apply that same transform to validation and test splits.',
  },
  {
    role: 'ML Engineer', topic: 'Mathematics & Statistics', difficulty: 'medium',
    question: 'When a dataset is severely imbalanced (e.g., 98% negative, 2% positive), why is accuracy misleading?',
    options: ['Predicting the majority class every time achieves 98% accuracy while missing all positives', 'Accuracy cannot be computed on binary labels', 'Positive samples become negative automatically', 'Loss always equals zero'], correct_index: 0,
    explanation: 'Metrics like precision, recall, F1, or PR-AUC better reflect minority-class performance.',
  },
  {
    role: 'ML Engineer', topic: 'Mathematics & Statistics', difficulty: 'hard',
    question: 'What does recall measure in a binary classifier?',
    options: ['The fraction of actual positive cases correctly identified by the model', 'The fraction of predicted positives that were right', 'The average prediction speed', 'The number of features used'], correct_index: 0,
    explanation: 'Recall = TP / (TP + FN), measuring how many true positives the model captured.',
  },
  {
    role: 'ML Engineer', topic: 'Deep Learning', difficulty: 'easy',
    question: 'Why do neural networks use non-linear activation functions like ReLU?',
    options: ['Without non-linearity, stacked layers collapse into a single linear transformation', 'To convert text files to CSV', 'To stop GPUs from heating up', 'To sort output labels alphabetically'], correct_index: 0,
    explanation: 'Non-linear activations allow neural networks to represent complex decision boundaries.',
  },
  {
    role: 'ML Engineer', topic: 'Deep Learning', difficulty: 'hard',
    question: 'What does dropout do during neural network training?',
    options: ['Randomly zeroes a fraction of activations each step to reduce co-adaptation and overfitting', 'Deletes corrupted rows from the CSV', 'Skips saving model checkpoints', 'Doubles the learning rate'], correct_index: 0,
    explanation: 'Dropout acts as regularization by preventing neurons from relying overly on specific peers.',
  },
  {
    role: 'ML Engineer', topic: 'SQL', difficulty: 'easy',
    question: 'Which SQL clause limits query output to the first 100 rows when sampling data?',
    options: ['LIMIT 100', 'FILTER 100', 'COUNT 100', 'SLICE 100'], correct_index: 0,
    explanation: 'LIMIT restricts the number of returned rows for quick inspection.',
  },
  {
    role: 'ML Engineer', topic: 'Model Deployment / MLOps', difficulty: 'medium',
    question: 'Why monitor prediction distributions after deploying an ML model to production?',
    options: ['Input data drift can silently degrade model accuracy over time', 'Models forget weights every midnight', 'Docker stops serving HTTP after 30 days', 'JSON responses change encoding'], correct_index: 0,
    explanation: 'Real-world input patterns shift, causing performance drops even when the code itself stays unchanged.',
  },
  {
    role: 'ML Engineer', topic: 'NLP / Computer Vision', difficulty: 'hard',
    question: 'Why does self-attention in a Transformer scale quadratically with sequence length?',
    options: ['Every token attends to every other token, forming an N×N attention matrix', 'Each token is duplicated twice per layer', 'Embeddings halve every step', 'Vocabulary size grows every epoch'], correct_index: 0,
    explanation: 'Computing pairwise attention scores across N tokens requires O(N²) memory and compute.',
  },
];

export function getFallbackQuestion(
  role: VgRole,
  skill: string,
  difficulty: QuizDifficulty,
  askedNormalized: Set<string>,
  id: number,
): QuizQuestion {
  const isUnused = (entry: BankEntry) =>
    !askedNormalized.has(normalizeQuestionText(entry.question));

  const skillLower = skill.toLowerCase();
  const candidates: Array<BankEntry | undefined> = [
    // 1. Exact role + skill + difficulty
    FALLBACK_BANK.find(
      (e) =>
        isUnused(e) &&
        e.role === role &&
        e.difficulty === difficulty &&
        (e.topic.toLowerCase().includes(skillLower) || skillLower.includes(e.topic.toLowerCase())),
    ),
    // 2. Exact role + skill (any difficulty)
    FALLBACK_BANK.find(
      (e) =>
        isUnused(e) &&
        e.role === role &&
        (e.topic.toLowerCase().includes(skillLower) || skillLower.includes(e.topic.toLowerCase())),
    ),
    // 3. Exact role + difficulty
    FALLBACK_BANK.find((e) => isUnused(e) && e.role === role && e.difficulty === difficulty),
    // 4. Exact role (any difficulty)
    FALLBACK_BANK.find((e) => isUnused(e) && e.role === role),
    // 5. Any role matching difficulty
    FALLBACK_BANK.find((e) => isUnused(e) && e.difficulty === difficulty),
    // 6. Any unused question
    FALLBACK_BANK.find((e) => isUnused(e)),
  ];

  const chosen = candidates.find(Boolean) ?? FALLBACK_BANK[0];
  return shuffleQuestionOptions({
    id,
    topic: chosen.topic,
    question: chosen.question,
    options: [...chosen.options],
    correct_index: chosen.correct_index,
    explanation: chosen.explanation,
    difficulty: chosen.difficulty,
    source: 'fallback',
  });
}
