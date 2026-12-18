---
title: "Processes: how programs run, and how to stop them"
date: 2026-11-24
category: "Linux Course"
tags: ["linux", "course", "processes", "signals"]
excerpt: "What a process is made of, how fork and exec work, how to watch and stop processes, and how you write your own shell."
series: "Linux from zero to your own tiny OS"
part: 7
draft: false
---
In Part 1 a program became a running thing when the CPU fetched its instructions from memory. In Part 2 you learned that the scheduler lets many programs share the CPU. In Part 6 you learned that every program runs as a user. This part puts those pieces together, and you will write a small shell with about 25 lines of C.

## The problem

When you type `ls`, the shell must start a new program, wait until it finishes, and then give you the prompt again. But the shell **is** a program too. How does one program start another one, without disappearing itself? The answer is two small system calls, and all of Unix is built on them. First, let us see what a process is.

## What a process is

A **process** is a program that is running, together with everything the kernel keeps about it. It has:

- a **PID**, its number, and a **PPID**, the number of its parent
- its own memory (Part 2: each process gets its own address space)
- its saved registers: the PC and others from Part 1, kept while it is not running
- the user it runs as (Part 6)
- a list of open files, the descriptors 0, 1 and 2 and any others

The kernel keeps all of this in one notebook entry per process. In the Linux source that entry is the C structure `struct task_struct`, in `include/linux/sched.h`. A context switch (Part 2) saves the registers into it and loads the registers of the next process from its entry.

The first process, PID 1, is `systemd` on most systems. Every other process has a parent. A second special one, PID 2, `kthreadd`, is the parent of the kernel's own helper threads:

```text
$ ps -eo pid,ppid,stat,cmd --forest
  PID  PPID STAT CMD
    2     0 S    [kthreadd]
    3     2 S     \_ [pool_workqueue_release]
    4     2 I<    \_ [kworker/R-rcu_gp]
```

(The first lines on your machine show PID 1 first, then more.) `--forest` draws the parent and child relation as a tree.

## How a process starts: fork, then exec

Unix does it in two steps, and each step is a system call:

1. **`fork`** makes a copy of the calling process. Now there are two almost identical processes, a parent and a child, each with its own PID. (On modern Linux the call underneath is named `clone`.)
2. **`exec`** (the call is `execve`) replaces the program inside a process with a different program. The PID stays the same. The old program is gone.

And one more call, **`wait`**, lets the parent sleep until its child ends.

When you type `ls`, the shell calls `fork`, the child calls `exec` to become `ls`, and the shell calls `wait`. That solves the puzzle: the shell does not disappear, because only its **copy** becomes `ls`. Try it with the diagram. Select `bash`, press **fork()**, then **exec a program** on the new child. Then select a process that has children and press **exit()**, and look where the children go.

```viz3d
processes
```

When a process ends and its parent has not yet collected its exit status, it stays in the process table as a **zombie**. A zombie uses no CPU and no memory. It only holds a table entry. When a parent dies first, its children become **orphans**, and PID 1 adopts them. In the source, the clone work is in `kernel/fork.c` (the function `kernel_clone()`), the program replacement is in `fs/exec.c`, and the exit and adoption logic is in `kernel/exit.c`.

## Build it: your own shell

You now know enough to build the core of a shell. Create `mini-shell.c`:

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    char line[1024];
    for (;;) {
        printf("mini$ ");
        fflush(stdout);
        if (!fgets(line, sizeof line, stdin)) break;       /* Ctrl+D ends the loop */

        char *argv[64];
        int argc = 0;
        for (char *w = strtok(line, " \t\n"); w && argc < 63; w = strtok(NULL, " \t\n"))
            argv[argc++] = w;
        argv[argc] = NULL;
        if (argc == 0) continue;
        if (!strcmp(argv[0], "exit")) break;

        pid_t pid = fork();                                 /* make a copy of ourselves */
        if (pid == 0) {
            execvp(argv[0], argv);                          /* the copy becomes the command */
            perror(argv[0]);                                /* only reached if exec failed */
            _exit(127);
        }
        int status;
        waitpid(pid, &status, 0);                           /* wait for the child to finish */
        if (WIFEXITED(status) && WEXITSTATUS(status) != 0)
            printf("[exit code %d]\n", WEXITSTATUS(status));
    }
    printf("\n");
    return 0;
}
```

How it works, step by step:

1. It prints a prompt and reads one line.
2. `strtok` cuts the line into words. The first word is the command, the rest are arguments.
3. `fork()` returns **twice**: in the parent it returns the child's PID, and in the child it returns 0. That is how each copy knows which one it is.
4. The child (`pid == 0`) calls `execvp`, which replaces it with the command. If it works, the next lines never run.
5. The parent calls `waitpid` and sleeps until the child ends. Then it prints the exit code if it was not 0.

Compile it and use it as a shell:

```text
$ gcc -Wall -o mini-shell mini-shell.c
$ ./mini-shell
mini$ echo hello world
hello world
mini$ ls /etc/hostname
/etc/hostname
mini$ nosuchcommand
nosuchcommand: No such file or directory
[exit code 127]
mini$ exit
```

(Press Ctrl+D or type `exit` to leave.) It is a real, working shell with no pipes, no wildcards and no variables. All of that is the shell rewriting your line, as you saw in Part 5, before it calls `fork`. Now watch the system calls:

```text
$ echo 'echo hi' | PATH=/usr/local/bin:/usr/bin:/bin strace -f -e trace=clone,execve,wait4 ./mini-shell
execve("./mini-shell", ["./mini-shell"], ...) = 0
mini$ clone(child_stack=NULL, flags=CLONE_CHILD_CLEARTID|CLONE_CHILD_SETTID|SIGCHLD ...
[pid   411] execve("/usr/local/bin/echo", ["echo", "hi"], ...) = -1 ENOENT (No such file or directory)
[pid   411] execve("/usr/bin/echo", ["echo", "hi"], ...) = 0
[pid   410] wait4(411, hi
[pid   411] +++ exited with 0 +++
<... wait4 resumed>[{WIFEXITED(s) && WEXITSTATUS(s) == 0}], 0, NULL) = 411
```

There is the whole story in six lines. `clone` is the fork. In the child, `execve` first tried `/usr/local/bin/echo`: not found. Then it tried `/usr/bin/echo`: success. That is what the `PATH` variable is: a list of folders, and the system tries them one by one. (Print it with `echo $PATH`, and compare with `which echo` from Part 3.) The parent then waits in `wait4` until child 411 exits with code 0. This is how every shell on every Linux machine starts every command.

## Watching processes

```text
$ ps aux
```

The columns of `ps aux`: `USER`, `PID`, `%CPU`, `%MEM`, `VSZ` (virtual size), `RSS` (RAM in use now, in KiB), `TTY`, `STAT`, `START`, `TIME`, `COMMAND`. The `STAT` letter says what the process is doing: `R` running, `S` sleeping, `D` waiting for the disk, `T` stopped, `Z` zombie. A `+` means it is in the foreground.

`top` shows the same live. Inside it: `q` quits, `P` sorts by CPU, `M` by memory, `1` shows each core. The line to read first:

```text
load average: 0.15, 0.08, 0.03
```

The **load average** counts the processes that are running or waiting to run, averaged over 1, 5 and 15 minutes. Compare it with the number of cores, which `nproc` prints. A load of 4 on 4 cores means the CPU is fully used. A load of 4 on 1 core means three processes are always waiting.

Memory is shown by `free`:

```text
$ free -h
               total        used        free      shared  buff/cache   available
Mem:           3.9Gi       184Mi       3.8Gi        12Mi        49Mi       3.7Gi
```

`buff/cache` is the file cache from Part 1: file data kept in RAM because RAM is faster than the disk. The kernel hands it back when programs need memory. That is why **`available`** is the number to read, not `free`.

## Background jobs

```text
$ sleep 300 &
[1] 2456
$ jobs
[1]+  Running                 sleep 300 &
$ fg %1
sleep 300
```

`&` starts a command in the background and prints its job number and PID. `jobs` lists them. `fg %1` brings job 1 to the foreground. Ctrl+Z pauses a foreground command, `bg` continues it in the background, and Ctrl+C stops it. When you close the terminal, the shell sends its jobs a hangup signal, and they usually end. Start a command with `nohup command &` and it ignores that signal. Its output goes to a file called `nohup.out`.

## Signals

A **signal** is a small message from the kernel to a process. Ctrl+C makes the kernel send one. The `kill` command sends one too, in spite of its name.

| Number | Name | Meaning |
|---|---|---|
| 1 | SIGHUP | Terminal closed. Many servers reload their settings on it |
| 2 | SIGINT | Interrupt. What Ctrl+C sends |
| 15 | SIGTERM | Please stop. The default for `kill`. The process can clean up |
| 9 | SIGKILL | Stop now. Cannot be caught or ignored |
| 19 | SIGSTOP | Pause. Cannot be caught |
| 18 | SIGCONT | Continue after a pause |

```text
$ kill 2456           send SIGTERM to PID 2456
$ kill -9 2456        send SIGKILL
$ pkill sleep         signal every process named sleep
$ pgrep -a sleep      list matching processes
```

Try SIGTERM first and give the process a few seconds. SIGKILL gives it no chance to save its data or remove its temporary files. You may only signal your own processes. Root may signal any.

### Build it: catch a signal

Create `sig.c`:

```c
#include <signal.h>
#include <stdio.h>
#include <unistd.h>

static void on_term(int s) { (void)s; write(1, "got SIGTERM, cleaning up, bye\n", 30); _exit(0); }
static void on_int(int s)  { (void)s; write(1, "got SIGINT (Ctrl+C), ignoring it\n", 33); }

int main(void) {
    signal(SIGTERM, on_term);
    signal(SIGINT, on_int);
    if (signal(SIGKILL, on_term) == SIG_ERR)
        printf("cannot catch SIGKILL\n");
    printf("pid %d waiting\n", getpid());
    fflush(stdout);
    for (;;) pause();
}
```

`signal(SIGTERM, on_term)` tells the kernel: "when this signal arrives, run my function". `pause()` sleeps until any signal comes. Run it in the background and send it signals:

```text
$ gcc -Wall -o sig sig.c
$ ./sig > out.txt &
$ kill -INT %1
$ kill -TERM %1
$ cat out.txt
cannot catch SIGKILL
pid 112 waiting
got SIGINT (Ctrl+C), ignoring it
got SIGTERM, cleaning up, bye
```

Look at the first line: the kernel **refused** to let your program catch SIGKILL. That is the point of it. If a program could catch every signal, there would be no way to stop a stuck one. Now run it again and use `kill -9`: it dies at once and prints nothing, because its function never ran.

## Priority

Each process has a **nice** value from -20 to 19. A higher number means "nicer", which means a lower priority. `nice -n 10 command` starts a command at 10. `renice -n 5 -p PID` changes a running one. Only root can lower the value.

```text
$ nice -n 10 sleep 5 &
$ ps -o pid,ni,cmd -C sleep
  PID  NI CMD
  107  10 sleep 5
```

## A process seen from the outside: /proc

Every process has a folder in `/proc` (Part 4: files that the kernel produces). In the shell, `$$` is the PID of the shell itself, and `$?` is the exit code of the last command (Part 3).

```text
$ echo $$
2201
$ ls -l /proc/$$/fd
lrwx------ 1 alice alice 64 ... 0 -> /dev/pts/0
lrwx------ 1 alice alice 64 ... 1 -> /dev/pts/0
lrwx------ 1 alice alice 64 ... 2 -> /dev/pts/0
```

There they are: the descriptors 0, 1 and 2 from Part 2, all pointing to your terminal. (`/proc/$$/status` shows memory, state and the UIDs from Part 6.)

## Lab

**1. Find and stop a runaway process.**

```text
$ yes > /dev/null &
$ ps -C yes -o pid,pcpu,stat,cmd
  PID %CPU STAT CMD
  148 98.5 R    yes
$ pkill yes
```

`yes` prints the letter `y` forever, and `> /dev/null` throws it away, so it uses a full CPU core: 98.5% and state `R`. Open `top` in another terminal and see it at the top. Then stop it with `pkill yes` and check with `jobs`.

**2. Make a zombie.**

```text
$ ( sleep 1 & exec sleep 60 ) &
$ sleep 3
$ ps -eo pid,ppid,stat,cmd | grep -E "sleep|defunct"
   93     1 S    sleep 60
   94    93 Z    [sleep] <defunct>
```

The subshell starts a short `sleep` in the background and then **replaces itself** (`exec`) with `sleep 60`. That process is now the parent of the short sleep, but it never calls `wait`. When the short sleep ends, nobody collects its exit status. Look at the `Z` line: its PPID (93) is the PID of the `sleep 60` line. Clean up with `pkill sleep`. Your PIDs will be different.

**3. See an orphan adopted.**

```text
$ bash -c 'sleep 100 & echo "child pid $!, my pid $$"; exit'
child pid 102, my pid 101
$ ps -o pid,ppid,cmd -C sleep
  PID  PPID CMD
  102     1 sleep 100
```

The parent shell (101) exited first. Its child `sleep` now has PPID **1**. On a normal system, PID 1 adopted it. Clean up with `pkill sleep`.

## Mistakes people make

- Reading `free` instead of `available`.
- Using `kill -9` first. It skips all cleanup.
- Believing a high load is always a CPU problem. It also counts processes waiting for the disk.
- Expecting `nohup` to restart a crashed program. It only ignores the hangup signal.
- Trying to kill a zombie. It is already dead. Fix the parent.
- Forgetting that `fork` returns twice.

## Checkpoint

1. In your own words, what do `fork`, `exec` and `wait` each do?
2. Why does the shell not disappear when it starts `ls`?
3. A server has 8 cores and a load average of 2. Is the CPU the problem?
4. What is the difference between SIGTERM and SIGKILL, and why can a program not catch SIGKILL?
5. A process shows `Z` in `ps`. What does it mean, and who must act?
6. In `mini-shell`, why do we call `_exit(127)` after `perror`?

<details>
<summary>Answers</summary>

1. `fork` makes a copy of the calling process with a new PID. `exec` replaces the program inside a process with another program and keeps the PID. `wait` lets a parent sleep until its child ends and collects its exit code.
2. Only a copy of the shell, the child, is replaced by `ls`. The original shell stays and waits.
3. No. Two runnable processes on eight cores leave most of the CPU idle.
4. SIGTERM asks the process to stop and lets it clean up. SIGKILL ends it at once. The kernel does not allow catching it, so a stuck program can always be stopped.
5. It is a zombie: it has finished, but its parent has not collected its exit status. The parent has to call `wait`, or be ended.
6. If `execvp` fails, the child is still a copy of the shell and would carry on running the shell loop. `_exit` ends the child right away, with the code 127 meaning "command not found".

</details>

## What comes next

You can now find files, change them, control who may touch them, and run and stop programs. In Part 8 you connect programs to each other with **pipes** and redirections, and you will see that all of it rests on the three descriptors 0, 1 and 2.
