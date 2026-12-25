# Shellstep

**Learn Linux step by step.** Shellstep is an interactive course where you first *watch* a command run (an animation follows it from the terminal through the shell and kernel to the filesystem), then *try it yourself* in a working practice terminal.

Everything runs in your browser against a simulated Linux machine. There is no backend, no account, no tracking, and nothing is installed or sent anywhere, so you cannot break anything.

## What is inside

- **19 lessons in 7 modules**, each split into short steps (a problem, the idea, the commands, a recap):
  1. Foundations: Introduction to Linux, Paths and Navigation, Listing files
  2. Working with Files: Reading files, Managing files, Links, Archives and Compression
  3. Text Tools: Searching text, Editing files, Text processing
  4. Users and Security: Users and permissions
  5. Running System: Processes, systemd services, Monitoring and performance, Schedule jobs
  6. System Setup: Package management, Disks and filesystem, Shell Configuration
  7. Networking: Network essentials
- **Watch mode**: step-by-step animation with play, pause, reset and 0.5x / 1x / 2x speed.
- **Try it mode**: a practice shell with a virtual filesystem, real permission checks, pipes, redirection, `&&`, `;`, wildcards, background jobs, and dozens of simulated commands (`ls`, `grep`, `find`, `chmod`, `ps`, `systemctl`, `crontab`, `apt`, `ip`, `ssh`, ...).
- **Cheatsheets**: one searchable card per module with a copy button on every command.
- Your progress, last lesson, notes and speed setting are saved in your browser's `localStorage`. They never leave your device.

## Tech stack

React 19, React Router 7, Vite, lucide-react. Plain JavaScript, hand-written CSS, no UI framework. The shell engine in `src/engine` is plain JS with no DOM access, so it can be tested in Node.

## Run it locally

You need [Node.js](https://nodejs.org) 20.19 or newer (22 recommended).

```bash
npm install
npm run dev       # development server with hot reload
npm run build     # production build into dist/
npm run preview   # serve the production build locally
npm run lint      # ESLint
```

## Project layout

```
src/
  pages/        Learn, Cheatsheets, About
  components/   LessonView, Terminal, FlowStage, ProblemScene, FileTree, Header, ...
  engine/       the simulated shell: fs.js (virtual filesystem), shell.js (parser, pipes, redirection),
                one file per command family (fileops, textops, usersops, procops, svcops, netops, ...),
                explain.js (turns a command into the animation plan)
  data/         course.js (modules and lessons), lessons/*.js (one file per lesson),
                cheatsheets.js, author.js
  index.css               all styling, driven by CSS variables
public/         favicon
vercel.json     Vercel config: SPA rewrite, security headers, caching
netlify.toml    Netlify config: same, for Netlify
```

### Adding a lesson

1. Create `src/data/lessons/<lesson-id>.js`, copying the shape of `links.js`.
2. Register it in `src/data/lessons/step4.js`.
3. Replay every command from the lesson in the engine and make sure the numbers in your text match the real output.

### Adding a command

Implement it in the matching `src/engine/*ops.js` file, then add its hints to `src/engine/explain.js` so the animation can describe it.

## Deploying

Shellstep builds to static files, so any static host works. Both configs in this repo already include the single-page-app fallback (so refreshing on `/learn/links` works), a strict Content Security Policy and other security headers, and long-lived caching for the hashed files in `/assets`.

**Vercel**

1. Push this repo to GitHub.
2. In Vercel choose *Add New, Project*, import the repo. The framework is detected as Vite; build command `npm run build`, output directory `dist`.
3. Deploy.

**Netlify**

1. Push this repo to GitHub.
2. In Netlify choose *Add new site, Import an existing project* and pick the repo. `netlify.toml` supplies build command `npm run build` and publish directory `dist`.
3. Deploy.

Or from the command line, after `npm run build`: `npx vercel --prod` or `npx netlify deploy --prod --dir=dist`.

If you add a font host, analytics script or any other third-party origin, add it to the `Content-Security-Policy` in **both** `vercel.json` and `netlify.toml`, or the browser will block it. Today the only external origins are Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`).

## Privacy and security

- No server, database, cookies, API keys or environment variables.
- No network requests besides loading the page and the fonts.
- Only `localStorage` is used, for your own progress and settings.
- External links open with `rel="noopener noreferrer"`.

## Built by

[Umair Faheem](https://www.linkedin.com/in/umairfaheem/). Feedback and corrections are welcome on [LinkedIn](https://www.linkedin.com/in/umairfaheem/) or [GitHub](https://github.com/umairfaheem042).
