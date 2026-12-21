import introduction from "./lessons/introduction-to-linux";
import listing from "./lessons/listing-files";
import step4 from "./lessons/step4";

const raw = [
  {
    id: "foundations",
    num: "01",
    title: "Foundations",
    color: "#c9a66b",
    blurb: "What Linux is, where things live, and how to move around.",
    lessons: [
      {
        id: "introduction-to-linux",
        title: "Introduction to Linux",
        summary:
          "What Linux is, how the filesystem is laid out, and how to ask the system for help.",
        ...introduction,
      },
      {
        id: "paths-and-navigation",
        title: "Paths and Navigation",
        summary:
          "Know where you are, and move anywhere with absolute and relative paths.",
        statLabels: ["CURRENT DIR", "PATH STYLE", "SHORTCUT"],
        suggestions: ["pwd", "ls", "cd projects", "cd ..", "cd -", "tree"],
        learn: [
          { text: "Find where you are with pwd", at: 1 },
          { text: "Read the tree that starts at /", at: 2 },
          { text: "Tell absolute from relative paths", at: 4 },
          { text: "Use . and .. to move around", at: 5 },
          { text: "Jump home with ~ and back with cd -", at: 7 },
        ],
        steps: [
          {
            label: "The question",
            badge: "PROBLEM",
            cwd: "~",
            title: "Where am I, and how do I move?",
            body: [
              "Every command you run happens somewhere. Before you create, read or delete anything, you need to know which directory you are in and how to reach another one.",
              "Linux has no drive letters. Everything lives in one tree that starts at a single root, written /.",
            ],
            keyIdea:
              "A path is just directions. You can give them from the root (absolute) or from where you stand (relative).",
            terminal: [],
          },
          {
            label: "pwd",
            badge: "COMMAND",
            cwd: "~",
            title: "Print the working directory",
            body: [
              "pwd prints the directory your shell is in right now. Your shell always has one, called the current working directory.",
              "A new terminal opens in your home directory, usually /home/<you>. The prompt shows it as ~.",
            ],
            keyIdea:
              "Not sure where you are? Run pwd. It never changes anything.",
            stats: { "CURRENT DIR": "/home/dev" },
            terminal: [{ cwd: "~", cmd: "pwd", out: ["/home/dev"] }],
          },
          {
            label: "The tree",
            badge: "CONCEPT",
            cwd: "~",
            title: "Everything hangs off /",
            body: [
              "The top of the tree is /, called root (not the same thing as the root user). Standard folders live inside it: /home for users, /etc for configuration, /var for logs and changing data, /tmp for scratch files.",
              "ls / lists what sits directly under the root.",
            ],
            keyIdea:
              "Paths use / to separate folders. Names are case sensitive: Notes and notes are different.",
            stats: { "PATH STYLE": "?" },
            terminal: [
              {
                cwd: "~",
                cmd: "ls /",
                out: [
                  "bin  boot  dev  etc  home  lib  mnt  proc  root  tmp  usr  var",
                ],
              },
            ],
          },
          {
            label: "Absolute",
            badge: "COMMAND",
            cwd: "/var/log",
            title: "Absolute paths start with /",
            body: [
              "An absolute path starts at the root and works from anywhere. cd /var/log takes you to the log directory no matter where you were.",
              "cd means change directory. Afterwards, pwd confirms where you landed.",
            ],
            keyIdea:
              "A leading / means absolute. The path means the same thing from every directory.",
            stats: { "CURRENT DIR": "/var/log", "PATH STYLE": "absolute" },
            terminal: [
              { cwd: "~", cmd: "cd /var/log" },
              { cwd: "/var/log", cmd: "pwd", out: ["/var/log"] },
            ],
          },
          {
            label: "Relative",
            badge: "COMMAND",
            cwd: "~/projects/webapp",
            title: "Relative paths start from here",
            body: [
              "A path without a leading / is relative to your current directory. From /home/dev/projects, cd webapp means /home/dev/projects/webapp.",
              "Relative paths are shorter, and they are what you will type most often.",
            ],
            keyIdea: "No leading /, so start from where you stand.",
            stats: {
              "CURRENT DIR": "/home/dev/projects/webapp",
              "PATH STYLE": "relative",
            },
            terminal: [
              { cwd: "/var/log", cmd: "cd /home/dev/projects" },
              { cwd: "~/projects", cmd: "cd webapp" },
              {
                cwd: "~/projects/webapp",
                cmd: "pwd",
                out: ["/home/dev/projects/webapp"],
              },
            ],
          },
          {
            label: ". and ..",
            badge: "COMMAND",
            cwd: "/home",
            title: "Dot and dot-dot",
            body: [
              ".. means the parent directory and . means the current one. cd .. goes up one level, and cd ../.. goes up two.",
              "You can combine them with names: ../Downloads means a sibling folder of the one you are in.",
            ],
            keyIdea: "..  is up one level.   .  is right here.",
            stats: { "CURRENT DIR": "/home", SHORTCUT: ".." },
            terminal: [
              { cwd: "~/projects/webapp", cmd: "cd .." },
              { cwd: "~/projects", cmd: "pwd", out: ["/home/dev/projects"] },
              { cwd: "~/projects", cmd: "cd ../.." },
            ],
          },
          {
            label: "~ home",
            badge: "COMMAND",
            cwd: "~",
            title: "Home is always one key away",
            body: [
              "~ expands to your home directory. cd ~ takes you home from anywhere, and a bare cd does the same.",
              "It also works inside paths: ~/projects is /home/dev/projects.",
            ],
            keyIdea: "Lost? Type cd on its own and you are home.",
            stats: { "CURRENT DIR": "/home/dev", SHORTCUT: "~" },
            terminal: [
              { cwd: "/home", cmd: "cd ~" },
              { cwd: "~", cmd: "pwd", out: ["/home/dev"] },
            ],
          },
          {
            label: "cd - and Tab",
            badge: "COMMAND",
            cwd: "/etc/nginx",
            title: "Go back, and type less",
            body: [
              "cd - jumps back to the previous directory and prints it. Run it twice and you toggle between two places.",
              'Press Tab to autocomplete names, and Tab twice to list the options. If a name has spaces, wrap it in quotes: cd "My Files".',
            ],
            keyIdea:
              "Tab is the biggest typing saver in the shell. Use it constantly.",
            stats: { "CURRENT DIR": "/etc/nginx", SHORTCUT: "-" },
            terminal: [
              { cwd: "~", cmd: "cd /etc/nginx" },
              { cwd: "/etc/nginx", cmd: "cd -", out: ["/home/dev"] },
              { cwd: "~", cmd: "cd -", out: ["/etc/nginx"] },
            ],
          },
          {
            label: "Recap",
            badge: "RECAP",
            title: "What you can do now",
            body: [
              "pwd shows where you are. cd moves you. Paths that start with / are absolute, the rest are relative.",
              "Shortcuts: .. is up, . is here, ~ is home, - is back.",
            ],
            keyIdea: "Next up: look at what is inside a directory with ls.",
            terminal: [],
          },
        ],
      },
      {
        id: "listing-files",
        title: "Listing files",
        summary:
          "See what is in a directory: sizes, dates, hidden files and patterns.",
        ...listing,
      },
    ],
  },
  {
    id: "working-with-files",
    num: "02",
    title: "Working with Files",
    color: "#4fa66a",
    blurb: "Read, create, move, link and bundle files.",
    lessons: [
      {
        id: "reading-files",
        title: "Reading files",
        summary: "View files of any size without opening an editor.",
      },
      {
        id: "managing-files",
        title: "Managing files",
        summary: "Create, copy, move and delete files and folders safely.",
      },
      {
        id: "links",
        title: "Links",
        summary:
          "Hard links and symlinks: two names for one file, and when to use which.",
      },
      {
        id: "archives-and-compression",
        title: "Archives and Compression",
        summary: "Bundle and shrink files with tar, gzip and zip.",
      },
    ],
  },
  {
    id: "text-tools",
    num: "03",
    title: "Text Tools",
    color: "#8a63c9",
    blurb: "Search, edit and reshape text from the terminal.",
    lessons: [
      {
        id: "searching-text",
        title: "Searching text",
        summary:
          "Find lines inside files with grep, and files on disk with find.",
      },
      {
        id: "editing-files",
        title: "Editing files",
        summary:
          "Change files from the terminal with nano, vim and redirection.",
      },
      {
        id: "text-processing",
        title: "Text processing",
        level: "Intermediate",
        summary: "Chain small tools with pipes: sort, uniq, cut, sed and awk.",
      },
    ],
  },
  {
    id: "users-and-security",
    num: "04",
    title: "Users and Security",
    color: "#e0894f",
    blurb: "Who you are and what you may do.",
    lessons: [
      {
        id: "users-and-permissions",
        title: "Users and permissions",
        summary:
          "Who can read, write and run what: users, groups, chmod and sudo.",
      },
    ],
  },
  {
    id: "running-system",
    num: "05",
    title: "Running System",
    color: "#4a90d9",
    blurb: "Processes, services, monitoring and scheduled jobs.",
    lessons: [
      {
        id: "processes",
        title: "Processes",
        summary: "See what is running, and stop it with signals.",
      },
      {
        id: "systemd-services",
        title: "systemd services",
        level: "Intermediate",
        summary:
          "Start, stop and inspect long-running services with systemctl.",
      },
      {
        id: "monitoring-and-performance",
        title: "Monitoring and performance",
        level: "Intermediate",
        summary: "Read CPU, memory, disk and load to spot what is slow.",
      },
      {
        id: "schedule-jobs",
        title: "Schedule jobs",
        summary: "Run commands on a timer with cron, or once, later, with at.",
      },
    ],
  },
  {
    id: "system-setup",
    num: "06",
    title: "System Setup",
    color: "#3aa6a0",
    blurb: "Packages, disks and your shell environment.",
    lessons: [
      {
        id: "package-management",
        title: "Package management",
        summary: "Install, update and remove software with apt and dnf.",
      },
      {
        id: "disks-and-filesystem",
        title: "Disks and filesystem",
        level: "Intermediate",
        summary:
          "Disks, partitions, mounts and how to see what is using space.",
      },
      {
        id: "shell-configuration",
        title: "Shell Configuration",
        summary:
          "Customise your shell with PATH, variables, aliases and startup files.",
      },
    ],
  },
  {
    id: "networking",
    num: "07",
    title: "Networking",
    color: "#d9577a",
    blurb: "Checking connections, ports and DNS.",
    lessons: [
      {
        id: "network-essentials",
        title: "Network essentials",
        level: "Intermediate",
        summary:
          "Check connectivity, ports and DNS, and fetch things from the network.",
      },
    ],
  },
];

export const modules = raw.map((m) => ({
  ...m,
  lessons: m.lessons.map((l) => ({
    time: "10 min",
    level: "Beginner",
    steps: [],
    learn: [],
    statLabels: [],
    ...l,
    ...(step4[l.id] ?? {}),
  })),
}));

export const allLessons = modules.flatMap((m) => m.lessons);
export const getLesson = (id) => allLessons.find((l) => l.id === id);
export const getModuleOf = (id) =>
  modules.find((m) => m.lessons.some((l) => l.id === id));
export const nextLesson = (id) => {
  const i = allLessons.findIndex((l) => l.id === id);
  return allLessons[i + 1] ?? null;
};
export const isDone = (lesson, progress) =>
  lesson.steps.length > 0 &&
  (progress[lesson.id] ?? -1) >= lesson.steps.length - 1;
