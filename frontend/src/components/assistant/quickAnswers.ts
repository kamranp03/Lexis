import { DESKTOP } from '../../api/client';

/** Answers to the most common questions: shown instantly, cost no AI request, work without AI set up. */
export const QUICK_ANSWERS: { q: string; a: string }[] = [
  {
    q: 'How do I connect a database?',
    a: [
      '1. Open **Databases** and click **Add database** (top right).',
      DESKTOP
        ? '2. Choose the engine and enter host, port, user, password and database, or paste a connection string.'
        : '2. Pick your provider (Neon, Supabase, Atlas, PlanetScale…) and paste its connection string. The engine is detected for you.',
      '3. Click **Test**, then **Save**.',
      '',
      'Your password is encrypted before it is saved.',
    ].join('\n'),
  },
  {
    q: 'Is my data safe? What does the AI see?',
    a: [
      'Lexis reads your database live and **never stores your rows**.',
      '',
      '- **Write, Fix, Optimize:** the AI sees table and column names plus your request, no rows.',
      '- **Explain:** sends the first 20 rows of the current result, only when you click it. You can turn this off in **Settings → Privacy & data**.',
      '- **This assistant:** sees only your chat.',
      '',
      'Connection passwords and API keys are encrypted. Click the shield icon in the sidebar for the full picture.',
    ].join('\n'),
  },
  {
    q: 'Which AI option should I choose?',
    a: [
      '- **Lexis Cloud AI:** nothing to set up, 50 free requests a day.',
      DESKTOP
        ? '- **Private Local AI:** runs on your computer with Ollama, works offline, nothing leaves your machine. Needs about 8 GB of memory.'
        : '- **Private Local AI:** available in the desktop app; runs fully on your computer.',
      '- **Your own API key:** OpenAI, Claude or Groq, no Lexis limit.',
      '',
      'Change it in **Settings → AI**, click **Test**, then **Save**.',
    ].join('\n'),
  },
  {
    q: 'How do I write a query in plain English?',
    a: [
      '1. Open the **SQL** tab of a database.',
      '2. Type what you want in the **Ask in plain English** bar at the top, e.g. *top 10 customers by order value*. Press **/** to jump there.',
      '3. Press **Enter**. Lexis writes the query into the editor and runs it if it only reads data.',
      '',
      'Queries that change data are never run automatically.',
    ].join('\n'),
  },
  {
    q: "Why can't I connect to my local database?",
    a: DESKTOP
      ? [
        'Check that the database is running and that host and port are right (often `localhost:5432` for PostgreSQL, `3306` for MySQL, `27017` for MongoDB).',
        '',
        'If it still fails, the error under **Test** says why: usually a wrong password or a database name that does not exist.',
      ].join('\n')
      : [
        'The web version can only reach databases on the internet (Neon, Supabase, Atlas, RDS…). Addresses like `localhost` or `192.168.x.x` are blocked for security.',
        '',
        'For local or private databases, use the **Lexis desktop app**.',
      ].join('\n'),
  },
];
