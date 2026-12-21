export default {
  statLabels: ['USER', 'HOST', 'KERNEL'],
  suggestions: ['whoami', 'hostname', 'uname -a', 'ls /', 'cat /etc/os-release', 'man ls'],
  learn: [
    { text: 'Tell the kernel, a distro and the shell apart', at: 1 },
    { text: 'Read a prompt and build a command', at: 2 },
    { text: 'Ask the system about itself', at: 3 },
    { text: 'Know what lives where under /', at: 4 },
    { text: 'Get help with --help and man', at: 6 },
  ],
  steps: [
    {
      label: 'The question',
      badge: 'PROBLEM',
      title: 'What am I actually logging in to?',
      body: [
        'You have a server, a cloud VM or a fresh laptop, and the instructions say "open a terminal". What is on the other side of that window?',
        'Most of the internet runs on Linux, so a few basic ideas pay off almost everywhere.',
      ],
      keyIdea: 'Linux is the kernel. A distribution adds tools and defaults. The shell is how you talk to it.',
      ghost: { host: '???', note: 'Which system is this?' },
      terminal: [],
    },
    {
      label: 'Shell',
      badge: 'CONCEPT',
      title: 'Kernel, distro and shell',
      body: [
        'The kernel talks to the hardware. A distribution such as Ubuntu, Debian or Fedora packages the kernel with tools and a package manager. The shell, usually bash, reads what you type and runs it.',
        'The prompt tells you who and where: dev@linux:~$ means user dev, on host linux, in the home directory (~).',
      ],
      keyIdea: 'The terminal is just the window. The shell is the program inside it.',
      stats: { USER: 'dev', HOST: 'linux' },
      terminal: [{ cmd: 'whoami' }, { cmd: 'hostname' }],
    },
    {
      label: 'Anatomy',
      badge: 'CONCEPT',
      title: 'The shape of a command',
      body: [
        'Every command looks like: command [options] [arguments]. Options start with - and change how it behaves. Arguments say what to act on.',
        'Words are separated by spaces, and Linux is case sensitive: ls works, LS does not.',
      ],
      keyIdea: 'If a command is not found, check spelling, capital letters and spaces first.',
      terminal: [{ cmd: 'echo hello linux' }, { cmd: 'ls -l /etc' }, { cmd: 'LS' }],
    },
    {
      label: 'System info',
      badge: 'COMMAND',
      title: 'Ask the system about itself',
      body: [
        'uname prints details about the running kernel. -r gives the version and -a gives everything on one line.',
        'Useful when you need to tell someone, or a bug report, exactly what you are running.',
      ],
      keyIdea: 'uname -a is the first thing support will ask for.',
      stats: { KERNEL: '6.8.0-generic' },
      terminal: [{ cmd: 'uname -r' }, { cmd: 'uname -a' }],
    },
    {
      label: 'The layout',
      badge: 'CONCEPT',
      title: 'Where things live',
      body: [
        'Under / every directory has a job: /home holds personal files, /etc configuration, /var logs and changing data, /usr installed programs, /bin essential commands, /tmp scratch files, /dev devices and /proc live system information.',
        'The tree on the left is this machine. Watch it as you explore.',
      ],
      keyIdea: 'Configuration is plain text in /etc and logs are plain text in /var/log. You can read both.',
      terminal: [{ cmd: 'ls /' }, { cmd: 'ls /etc' }],
    },
    {
      label: 'Reading',
      badge: 'COMMAND',
      title: 'Everything is a file',
      body: [
        'Most things in Linux are files, and many are plain text. cat prints a file to the screen.',
        '/etc/hostname holds this machine\'s name, and /etc/os-release tells you which distribution it is.',
      ],
      keyIdea: 'No special tools needed to inspect the system: cat, ls and your eyes.',
      terminal: [{ cmd: 'cat /etc/hostname' }, { cmd: 'cat /etc/os-release' }],
    },
    {
      label: 'Help',
      badge: 'COMMAND',
      title: 'Getting help',
      body: [
        'Nobody remembers every option. Most commands print a short summary with --help, and man shows the full manual page.',
        'In a real terminal man opens a pager: press space to page down, / to search and q to quit.',
      ],
      keyIdea: 'When stuck, try command --help first, then man command.',
      terminal: [{ cmd: 'ls --help' }, { cmd: 'man pwd' }],
    },
    {
      label: 'Recap',
      badge: 'RECAP',
      title: 'What you can do now',
      body: [
        'You can tell a kernel from a distribution, read a prompt, build a command, and look around with uname, ls and cat.',
        'You also know where to find help when you forget an option.',
      ],
      keyIdea: 'Next up: moving around the filesystem with paths and cd.',
      terminal: [],
    },
  ],
}