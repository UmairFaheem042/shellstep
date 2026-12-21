// Cheatsheet content: one entry per module id (see course.js), each a list of groups.
// A row is [command, what it does]. Words in CAPITALS (FILE, DIR, PID...) are placeholders you replace;
// the command is shown and copied exactly as written. Every command here is one the course teaches.
export const cheatsheets = {
  foundations: [
    {
      title: 'Where am I',
      rows: [
        ['pwd', 'Print the folder you are in'],
        ['whoami', 'Print your user name'],
        ['uname -a', 'Kernel name, version and machine'],
        ['man COMMAND', 'Read the manual page of a command'],
        ['ls --help', 'Short usage text, works for most commands'],
      ],
    },
    {
      title: 'Move around',
      rows: [
        ['cd DIR', 'Go into a folder (relative to where you are)'],
        ['cd /var/log', 'Go to an absolute path: it starts at /'],
        ['cd ..', 'Up one level'],
        ['cd ~', 'Home (a bare cd does the same)'],
        ['cd -', 'Back to the folder you were in before'],
      ],
    },
    {
      title: 'List files',
      rows: [
        ['ls', 'List the current folder'],
        ['ls -a', 'Include hidden files (names that start with .)'],
        ['ls -l', 'Long format: permissions, owner, size, date'],
        ['ls -lh DIR', 'Sizes people can read: 4.0K, 12M'],
        ['ls -lhS DIR', 'Biggest first'],
        ['ls -lt DIR', 'Newest first'],
        ['ls *.txt', 'A pattern: every name that ends in .txt'],
        ['ls -R DIR', 'Folders below DIR too'],
        ['tree DIR', 'The same as a drawn tree'],
      ],
    },
  ],

  'working-with-files': [
    {
      title: 'Read',
      rows: [
        ['cat FILE', 'Print the whole file'],
        ['cat -n FILE', 'Print it with line numbers'],
        ['less FILE', 'Page through it (q quits, / searches)'],
        ['head -n 5 FILE', 'First 5 lines'],
        ['tail -n 5 FILE', 'Last 5 lines'],
        ['tail -f FILE', 'Follow a file as it grows (Ctrl C stops)'],
        ['wc -l FILE', 'Count the lines'],
        ['file FILE', 'What kind of file is it'],
      ],
    },
    {
      title: 'Create, copy, move, delete',
      rows: [
        ['touch FILE', 'Create an empty file, or update its time'],
        ['mkdir -p DIR/SUB', 'Create a folder and the ones above it'],
        ['cp FILE COPY', 'Copy a file'],
        ['cp -r DIR COPY', 'Copy a folder and everything in it'],
        ['mv FILE NEW', 'Rename or move (the same command)'],
        ['rm FILE', 'Delete a file. There is no trash'],
        ['rm -r DIR', 'Delete a folder and everything in it'],
        ['rmdir DIR', 'Delete a folder only if it is empty'],
      ],
    },
    {
      title: 'Links',
      rows: [
        ['ln FILE LINK', 'Hard link: a second name for the same data'],
        ['ln -s TARGET LINK', 'Symlink: a shortcut that points at a path'],
        ['ls -li FILE LINK', 'Same inode number means the same file'],
        ['readlink LINK', 'Where a symlink points'],
      ],
    },
    {
      title: 'Archives',
      rows: [
        ['tar -czf ARCHIVE.tar.gz DIR', 'Pack and compress a folder'],
        ['tar -tf ARCHIVE.tar.gz', 'List what is inside, without unpacking'],
        ['tar -xzf ARCHIVE.tar.gz -C DIR', 'Unpack into a folder'],
        ['gzip -k FILE', 'Compress one file and keep the original'],
        ['zip -r ARCHIVE.zip DIR', 'Make a zip of a folder'],
        ['unzip ARCHIVE.zip -d DIR', 'Unpack a zip into a folder'],
      ],
    },
  ],

  'text-tools': [
    {
      title: 'Search inside files',
      rows: [
        ['grep PATTERN FILE', 'Lines that contain PATTERN'],
        ['grep -i PATTERN FILE', 'Ignore upper and lower case'],
        ['grep -n PATTERN FILE', 'Show line numbers'],
        ['grep -v PATTERN FILE', 'Lines that do NOT match'],
        ['grep -c PATTERN FILE', 'Only count the matching lines'],
        ['grep -rn PATTERN DIR', 'Search every file below DIR'],
        ['grep -E "ONE|TWO" FILE', 'Either word (extended pattern)'],
      ],
    },
    {
      title: 'Find files',
      rows: [
        ['find DIR -name "*.sh"', 'By name'],
        ['find DIR -type f', 'Only files (-type d for folders)'],
        ['find DIR -size +1M', 'Bigger than 1 MB'],
        ['find DIR -mtime +20', 'Changed more than 20 days ago'],
        ['which COMMAND', 'Which program runs when you type it'],
        ['whereis COMMAND', 'Its program, manual and source'],
      ],
    },
    {
      title: 'Edit and write',
      rows: [
        ['nano FILE', 'Easy editor: Ctrl O saves, Ctrl X quits'],
        ['vim FILE', 'i to type, Esc then :wq to save and quit'],
        ['echo "TEXT" > FILE', 'Write TEXT to a file (replaces it)'],
        ['echo "TEXT" >> FILE', 'Add TEXT to the end of a file'],
      ],
    },
    {
      title: 'Reshape text',
      rows: [
        ['sort FILE', 'Sort the lines'],
        ['sort -rn FILE', 'Biggest number first'],
        ['uniq -c', 'Count repeats (sort first, it reads neighbours)'],
        ['cut -d, -f2 FILE', 'Take column 2 of a comma-separated file'],
        ['tr a-z A-Z', 'Swap characters (reads a pipe, not a file)'],
        ["sed 's/OLD/NEW/' FILE", 'Replace the first OLD on each line'],
        ["sed -n '2p' FILE", 'Print only line 2'],
        ["sed '/WORD/d' FILE", 'Drop the lines that contain WORD'],
        ["awk -F, '{print $2}' FILE", 'Print column 2, split on commas'],
        ['diff OLD NEW', 'Show what differs between two files'],
        ['cut -d, -f3 FILE | sort | uniq -c | sort -rn', 'A pipe: count and rank a column'],
      ],
    },
  ],

  'users-and-security': [
    {
      title: 'Who am I',
      rows: [
        ['whoami', 'Your user name'],
        ['id', 'Your user id and the groups you are in'],
        ['ls -l FILE', 'Owner, group and the rwx bits of a file'],
        ['ls -ld DIR', 'The same for a folder itself'],
      ],
    },
    {
      title: 'chmod',
      rows: [
        ['chmod 644 FILE', 'Owner reads and writes, everyone else reads'],
        ['chmod 600 FILE', 'Owner only'],
        ['chmod 755 FILE', 'Owner all, others read and run (scripts, folders)'],
        ['chmod u+x FILE', 'Let the owner run it'],
        ['chmod g+w FILE', 'Let the group write'],
        ['chmod o-r FILE', 'Take read away from others'],
        ['chmod a=r FILE', 'Everyone gets read only, nothing else'],
        ['umask', 'Show what new files leave out (022 gives 644)'],
      ],
    },
    {
      title: 'Owners and other users',
      rows: [
        ['sudo COMMAND', 'Run one command as root'],
        ['sudo chown USER:GROUP FILE', 'Change owner and group'],
        ['sudo useradd -m USER', 'New account with a home folder'],
        ['sudo passwd USER', 'Set that account password'],
        ['su - USER', 'Become another user (exit comes back)'],
      ],
    },
  ],

  'running-system': [
    {
      title: 'Processes',
      rows: [
        ['ps aux', 'Every process, with owner, CPU and memory'],
        ['ps aux | grep NAME', 'Find a process by name'],
        ['ps -p PID', 'One process by its id'],
        ['top', 'Live view of the busiest processes (q quits)'],
        ['kill PID', 'Ask it to stop (TERM): it may clean up first'],
        ['kill -9 PID', 'Force it to stop. The last resort'],
        ['kill -l', 'List the signal names'],
        ['sleep 300 &', 'Run in the background as a job'],
        ['jobs', 'List your background jobs'],
        ['kill %1', 'Stop job 1'],
      ],
    },
    {
      title: 'Services (systemd)',
      rows: [
        ['systemctl status UNIT', 'Is it running, since when, last log lines'],
        ['sudo systemctl start UNIT', 'Start it now'],
        ['sudo systemctl stop UNIT', 'Stop it now'],
        ['sudo systemctl restart UNIT', 'Stop and start (drops connections)'],
        ['sudo systemctl reload UNIT', 'Re-read its config without a restart'],
        ['sudo systemctl enable UNIT', 'Start it at every boot'],
        ['systemctl is-active UNIT', 'Running right now? (active or inactive)'],
        ['systemctl is-enabled UNIT', 'Will it start at boot?'],
        ['journalctl -u UNIT -n 20', 'The last 20 log lines of one service'],
        ['journalctl -p err', 'Only errors and worse'],
      ],
    },
    {
      title: 'Watch the machine',
      rows: [
        ['uptime', 'How long it has run, and the load average'],
        ['free -h', 'Memory, readable sizes'],
        ['vmstat 1 5', 'CPU, memory and I/O: 5 samples, 1 second apart'],
        ['df -h', 'Free space on every disk'],
        ['du -sh DIR', 'How big one folder is'],
        ['du -h --max-depth=1 DIR', 'Size of each folder one level down'],
      ],
    },
    {
      title: 'Schedule',
      rows: [
        ['crontab -l', 'Show your scheduled jobs'],
        ['crontab FILE', 'Install the jobs listed in FILE'],
        ['crontab -r', 'Remove all your jobs. No questions asked'],
        ['30 2 * * * /path/to/script.sh', 'A cron line: minute hour day month weekday command (here 02:30 daily)'],
        ['at -f SCRIPT 17:30', 'Run a script once, at 17:30'],
        ['atq', 'List the jobs waiting for at'],
        ['atrm ID', 'Cancel an at job'],
      ],
    },
  ],

  'system-setup': [
    {
      title: 'Packages (Debian and Ubuntu)',
      rows: [
        ['sudo apt update', 'Refresh the list of what is available'],
        ['apt search WORD', 'Search package names and descriptions'],
        ['apt show PACKAGE', 'Version, size and dependencies'],
        ['sudo apt install PACKAGE', 'Install it (and what it needs)'],
        ['sudo apt remove PACKAGE', 'Uninstall it'],
        ['sudo apt autoremove', 'Remove dependencies nothing uses any more'],
        ['apt list --upgradable', 'What has a newer version'],
        ['sudo apt upgrade', 'Install those newer versions'],
        ['dpkg -l PACKAGE', 'Is it installed, and which version'],
        ['sudo dnf install -y PACKAGE', 'The same on Fedora (-y answers yes)'],
      ],
    },
    {
      title: 'Disks',
      rows: [
        ['lsblk', 'Disks and partitions as a tree'],
        ['lsblk -f', 'Add filesystem type, label and UUID'],
        ['df -h', 'Free space on every mounted disk'],
        ['mount', 'List what is mounted where'],
        ['sudo mount DEVICE DIR', 'Attach a partition to a folder'],
        ['sudo umount DIR', 'Detach it (fails if you are inside it)'],
        ['cat /etc/fstab', 'What mounts at boot'],
        ['sudo mount -a', 'Mount everything listed in fstab'],
      ],
    },
    {
      title: 'Shell configuration',
      rows: [
        ['echo $PATH', 'The folders searched for commands'],
        ['export PATH=$PATH:DIR', 'Add a folder to PATH for this session'],
        ['NAME=value', 'A variable that only this shell sees'],
        ['export NAME=value', 'A variable that child programs inherit'],
        ['printenv NAME', 'Show one exported variable'],
        ['unset NAME', 'Remove a variable'],
        ["alias ll='ls -l'", 'A short name for a longer command'],
        ['unalias ll', 'Remove the alias'],
        ['type COMMAND', 'Is it an alias, a builtin or a program'],
        ['source ~/.bashrc', 'Re-read your startup file now'],
      ],
    },
  ],

  networking: [
    {
      title: 'This machine',
      rows: [
        ['ip -br addr', 'Interfaces and their addresses, one line each'],
        ['ip route', 'Where traffic goes (the default is your gateway)'],
        ['ip neigh', 'Machines seen on your local network'],
        ['cat /etc/hosts', 'Names you set by hand, checked before DNS'],
      ],
    },
    {
      title: 'Is it reachable',
      rows: [
        ['ping -c 3 HOST', 'Send 3 echo requests, then stop'],
        ['ss -tln', 'Ports listening for TCP'],
        ['sudo ss -tlnp', 'Add the program that owns each port'],
        ['ssh USER@HOST COMMAND', 'Run one command on another machine'],
      ],
    },
    {
      title: 'DNS',
      rows: [
        ['dig example.com', 'The full DNS answer'],
        ['dig +short example.com', 'Only the address'],
        ['dig +short example.com MX', 'Mail servers (also NS, TXT, A, AAAA)'],
        ['dig @8.8.8.8 example.com', 'Ask a particular DNS server'],
      ],
    },
    {
      title: 'Fetch',
      rows: [
        ['curl URL', 'Print what the server sends'],
        ['curl -I URL', 'Only the response headers'],
        ['curl -sL URL', 'Quiet, and follow redirects'],
        ['curl -o FILE URL', 'Save the answer to a file'],
      ],
    },
  ],
}
