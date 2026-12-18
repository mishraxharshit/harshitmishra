---
title: "Streams and pipes: how programs talk to each other"
date: 2026-11-24
category: "Linux Course"
tags: ["linux", "course", "pipes", "text"]
excerpt: "The three streams, redirection, pipes, and the text tools that let small commands work as a team. You also teach your own shell to redirect and pipe."
series: "Linux from zero to your own tiny OS"
part: 8
draft: false
---
Most Linux commands do one small job. `wc` counts. `sort` sorts. `grep` finds lines. On their own they look boring. Joined together they can answer real questions about a real server in one line. This part shows how the joining works, and it all rests on the three descriptors you met in Part 2.

## The problem

You have a log file with a million lines. You want to know which visitor made the most requests. No single command does that. But five small ones can, if each one can hand its result to the next. For that, programs need a standard way to take input and give output, without knowing where they come from or go to. Linux solved it with three **streams**.

## Three streams

Every process starts with three descriptors already open (Part 2, and you saw them in `/proc/$$/fd` in Part 7):

| Descriptor | Name | Normally connected to |
|---|---|---|
| 0 | standard input, **stdin** | the keyboard |
| 1 | standard output, **stdout** | the screen |
| 2 | standard error, **stderr** | the screen |

A program reads from 0 and writes normal results to 1. It writes its complaints to 2. Both 1 and 2 go to your screen, so they look the same, but they are **two different streams**. See it:

```text
$ ls /etc/hostname /nonexistent
ls: cannot access '/nonexistent': No such file or directory
/etc/hostname
```

`ls` was given one file that exists and one that does not. The line `/etc/hostname` came through stream 1. The complaint came through stream 2. They are separate, and that is the key to everything that follows.

## Redirection: changing where a stream goes

The shell lets you point each stream somewhere else:

| Syntax | Meaning |
|---|---|
| `cmd > file` | Send stdout to a file. **Empties the file first** |
| `cmd >> file` | Append stdout to the end of a file |
| `cmd < file` | Read stdin from a file |
| `cmd 2> file` | Send stderr to a file |
| `cmd > file 2>&1` | Send both stdout and stderr to the same file |
| `cmd 2> /dev/null` | Throw away the errors |

Try each, and read what ended up where:

```text
$ ls /etc/hostname /nonexistent > out.txt
ls: cannot access '/nonexistent': No such file or directory
$ cat out.txt
/etc/hostname
$ ls /etc/hostname /nonexistent 2> err.txt
/etc/hostname
$ cat err.txt
ls: cannot access '/nonexistent': No such file or directory
```

With `>` only stdout went to the file, so the complaint still reached the screen. With `2>` it is the other way round. Now the order trap, which catches everyone:

```text
$ ls /etc/hostname /nonexistent 2>&1 > o1.txt
ls: cannot access '/nonexistent': No such file or directory
$ cat o1.txt
/etc/hostname
$ ls /etc/hostname /nonexistent > o2.txt 2>&1
$ cat o2.txt
ls: cannot access '/nonexistent': No such file or directory
/etc/hostname
```

Read `2>&1` as "make descriptor 2 point **where descriptor 1 points right now**". The shell processes redirections from left to right. In the first line, descriptor 1 still pointed to the screen when `2>&1` ran, so stderr copied the screen. Then `> o1.txt` moved only stdout to the file. In the second line the file came first, so stderr copied the file. To send both to one file, always write `> file 2>&1`.

Two more forms you will use often:

```text
$ echo one > l.txt; echo two >> l.txt; echo three >> l.txt
$ wc -l < l.txt
3
$ cat <<'EOF'
line one
line two
EOF
line one
line two
```

The second one is a **here document**: everything up to the line `EOF` is fed to the command as its input. You will use it in scripts.

## Inside: the program never knows

Here is the most important thing in this part. The program `ls` does not contain any code for `>`. It writes to descriptor 1, as always. Redirection is done by the **shell**, in the child process, **between `fork` and `exec`** (Part 7). For `cmd > file`, the child does this:

1. `open("file", ...)` returns a descriptor, say 3.
2. `dup2(3, 1)` makes descriptor 1 point to the same open file as descriptor 3.
3. `close(3)`.
4. `execve("cmd", ...)`. The new program starts with descriptor 1 already pointing to the file.

An `exec` keeps the open descriptors. So the program writes to "the screen" as it believes, and the bytes go to a file. This is why `mini-cat` in Part 3 never needed any redirection code. In the source, `dup2` is handled in `fs/file.c`.

## Pipes

A **pipe** connects the stdout of one process to the stdin of another. You write it with `|`:

```text
$ echo hi | tr a-z A-Z
HI
```

What does the kernel do? Watch with `strace` (`-f` follows the children):

```text
$ strace -f -e trace=pipe2,dup2,clone,execve bash -c 'echo hi | tr a-z A-Z'
pipe2([3, 4], 0)                        = 0
clone(child_stack=NULL, flags=CLONE_CHILD_CLEARTID|CLONE_CHILD_SETTID|SIGCHLD ...) = 120
[pid   120] dup2(4, 1)                  = 1
clone(child_stack=NULL, flags=CLONE_CHILD_CLEARTID|CLONE_CHILD_SETTID|SIGCHLD ...) = 121
[pid   121] dup2(3, 0)                  = 0
[pid   121] execve("/usr/bin/tr", ["tr", "a-z", "A-Z"], ...) = 0
HI
```

Read it as a story:

1. `pipe2([3, 4], 0)`: the kernel makes a pipe and returns **two** descriptors: 3 is the **read end**, 4 is the **write end**. It is a small buffer inside the kernel.
2. The shell forks the first child (120). It calls `dup2(4, 1)`: descriptor 1 now points to the write end. Whatever it prints goes into the pipe. (`echo` is built into bash, so this child needs no `execve`.)
3. The shell forks the second child (121). It calls `dup2(3, 0)`: descriptor 0 now points to the read end. Then it executes `tr`, which reads from "the keyboard" and in fact reads from the pipe.

The two programs run **at the same time**. Move the data through the pipes yourself. Press **Slow reader** and see what happens when the last program cannot keep up:

```viz3d
pipes
```

A pipe has a limited buffer, 65,536 bytes on Linux. If the writer is faster than the reader, the buffer fills, and the kernel **puts the writer to sleep** until there is room. If the reader is faster, the kernel puts the reader to sleep until data arrives. Nobody has to write any code for that. It is also why you can pipe 100 GB of data through `grep` on a machine with 4 GB of RAM: the data never sits anywhere in full.

One more rule. A reader gets "end of file" (a `read` that returns 0) only when the pipe is empty and **every** copy of the write end is closed. That is why the shell closes the spare copies of both ends after forking. If it forgot, the last program would wait for ever. You will see exactly this in the code below. The pipe is implemented in `fs/pipe.c`.

## A real log to work on

Let us practise on a web server log. Create a file called `access.log` with this content. Each line is one request: the visitor's address, the time, the request, the status code (200 is success, 404 not found, 500 server error) and the number of bytes sent.

```text
203.0.113.5 - - [24/Nov/2026:10:01:12 +0000] "GET /index.html HTTP/1.1" 200 1043
203.0.113.5 - - [24/Nov/2026:10:01:13 +0000] "GET /style.css HTTP/1.1" 200 512
198.51.100.7 - - [24/Nov/2026:10:02:01 +0000] "GET /index.html HTTP/1.1" 200 1043
198.51.100.7 - - [24/Nov/2026:10:02:05 +0000] "GET /about.html HTTP/1.1" 404 209
192.0.2.44 - - [24/Nov/2026:10:03:40 +0000] "POST /login HTTP/1.1" 302 0
192.0.2.44 - - [24/Nov/2026:10:03:41 +0000] "GET /dashboard HTTP/1.1" 200 2048
203.0.113.5 - - [24/Nov/2026:10:04:10 +0000] "GET /index.html HTTP/1.1" 200 1043
203.0.113.9 - - [24/Nov/2026:10:05:02 +0000] "GET /api/data HTTP/1.1" 500 87
203.0.113.9 - - [24/Nov/2026:10:05:03 +0000] "GET /api/data HTTP/1.1" 500 87
198.51.100.7 - - [24/Nov/2026:10:06:15 +0000] "GET /style.css HTTP/1.1" 304 0
192.0.2.44 - - [24/Nov/2026:10:07:00 +0000] "GET /dashboard HTTP/1.1" 200 2048
203.0.113.5 - - [24/Nov/2026:10:08:30 +0000] "GET /missing.png HTTP/1.1" 404 209
```

(Use `nano access.log`, or paste it in with `cat > access.log` and press Ctrl+D at the end. The addresses are reserved for documentation, so they never belong to anybody.) Now meet the tools.

### Look, count, cut

```text
$ wc -l access.log
12 access.log
$ head -n 2 access.log
203.0.113.5 - - [24/Nov/2026:10:01:12 +0000] "GET /index.html HTTP/1.1" 200 1043
203.0.113.5 - - [24/Nov/2026:10:01:13 +0000] "GET /style.css HTTP/1.1" 200 512
$ cut -d' ' -f1 access.log | head -n 3
203.0.113.5
203.0.113.5
198.51.100.7
$ echo hello | tr a-z A-Z
HELLO
```

`cut -d' ' -f1` cuts each line at spaces (`-d`) and keeps field 1 (`-f1`). `tr a-z A-Z` translates characters, here lower to upper case.

### sort, uniq and the building-up habit

`sort` sorts lines. `uniq -c` collapses **neighbouring** equal lines into one and counts them. Because only neighbours are collapsed, you always sort first. Build the answer to "which visitor made the most requests?" one stage at a time. Run each step and look before you add the next:

```text
$ awk '{print $1}' access.log | sort | uniq -c | sort -rn
      4 203.0.113.5
      3 198.51.100.7
      3 192.0.2.44
      2 203.0.113.9
```

Read it from left to right. `awk '{print $1}'` prints the first word of each line, the address. `sort` puts equal addresses next to each other. `uniq -c` counts each group. `sort -rn` sorts by number (`-n`), biggest first (`-r`). One line, four tools, no temporary files. The same pattern answers many questions. Status codes:

```text
$ awk '{print $9}' access.log | sort | uniq -c
      6 200
      1 302
      1 304
      2 404
      2 500
```

Most requested pages:

```text
$ awk '{print $7}' access.log | sort | uniq -c | sort -rn | head -n 3
      3 /index.html
      2 /style.css
      2 /dashboard
```

### grep and regular expressions

`grep` prints the lines that match a pattern. A pattern can be a plain word, or a **regular expression**, a small language for describing text:

| Pattern | Meaning |
|---|---|
| `.` | Any one character |
| `*` | The thing before it, zero or more times |
| `+` | The thing before it, one or more times (with `-E`) |
| `?` | The thing before it, zero or one time (with `-E`) |
| `^` and `$` | Start and end of the line |
| `[abc]`, `[0-9]` | One character from the set |
| `[^abc]` | One character **not** in the set |
| `(a\|b)` | Either a or b (with `-E`) |
| `\.` | A real dot, not "any character" |

```text
$ grep ' 500 ' access.log
203.0.113.9 - - [24/Nov/2026:10:05:02 +0000] "GET /api/data HTTP/1.1" 500 87
203.0.113.9 - - [24/Nov/2026:10:05:03 +0000] "GET /api/data HTTP/1.1" 500 87
$ grep -c ' 404 ' access.log
2
$ grep -v ' 200 ' access.log | wc -l
6
$ grep -E '"(GET|POST) /api' access.log | cut -c1-80
203.0.113.9 - - [24/Nov/2026:10:05:02 +0000] "GET /api/data HTTP/1.1" 500 87
203.0.113.9 - - [24/Nov/2026:10:05:03 +0000] "GET /api/data HTTP/1.1" 500 87
$ grep -cE '^203\.0\.113\.[0-9]+ ' access.log
6
```

The options: `-c` counts the matching lines, `-v` inverts (lines that do **not** match), `-n` shows line numbers, `-i` ignores case, `-r` searches a whole folder, `-E` turns on the extended regular expressions. Put the pattern in **single quotes**, so the shell (Part 5) does not rewrite it before `grep` sees it. The last example reads: a line that starts with `203.0.113.`, then one or more digits, then a space.

### sed: change text as it flows

`sed` edits a stream. Its most used form is `s/old/new/`, "substitute":

```text
$ sed 's/GET/FETCH/' access.log | head -n 2 | cut -c1-75
203.0.113.5 - - [24/Nov/2026:10:01:12 +0000] "FETCH /index.html HTTP/1.1" 200 1043
203.0.113.5 - - [24/Nov/2026:10:01:13 +0000] "FETCH /style.css HTTP/1.1" 200 512
$ sed -n '2,3p' access.log | cut -c1-60
203.0.113.5 - - [24/Nov/2026:10:01:13 +0000] "GET /style.css
198.51.100.7 - - [24/Nov/2026:10:02:01 +0000] "GET /index.h
```

Add `g` at the end (`s/a/b/g`) to replace every match in a line, not just the first. `-n '2,3p'` prints only lines 2 to 3. With `-i`, `sed` changes the file itself instead of printing, so be careful.

### awk: tiny programs on columns

`awk` splits every line into words ($1, $2 ...) and runs a small program on each line. It is perfect for logs:

```text
$ awk '$9 >= 500 {print $1, $7, $9}' access.log
203.0.113.9 /api/data 500
203.0.113.9 /api/data 500
$ awk '$9 == 404 {n++} END {print n " not found"}' access.log
2 not found
$ awk '{s+=$10} END {print s}' access.log
8329
```

The shape is `condition { action }`. The first one prints three columns of every line whose status is 500 or more. The second counts. The third adds up column 10, the bytes. `END` runs once after the last line.

### tee and xargs

```text
$ awk '{print $9}' access.log | sort -u | tee codes.txt | wc -l
5
$ find . -name "*.log" | xargs wc -l
12 ./access.log
```

`tee` copies its input to a file **and** passes it on, like a T-piece in a water pipe. `xargs` solves one problem: some commands (like `wc` here) want file names as **arguments**, not on stdin. `xargs` reads names from stdin and puts them on the command line.

## Build it: teach your shell to redirect and pipe

In Part 7 you built `mini-shell`. You now know how redirection and pipes work inside, so add them. Create `mini-shell2.c`:

```c
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

static int pipefd[2] = {-1, -1};

/* Cut text into words. A "> file" pair is removed and remembered in *outfile. */
static int parse(char *text, char **argv, char **outfile) {
    int argc = 0;
    *outfile = NULL;
    for (char *w = strtok(text, " \t\n"); w; w = strtok(NULL, " \t\n")) {
        if (!strcmp(w, ">")) *outfile = strtok(NULL, " \t\n");
        else if (argc < 63) argv[argc++] = w;
    }
    argv[argc] = NULL;
    return argc;
}

/* Start one command in a child. in/out replace descriptors 0 and 1 (or -1 to keep them). */
static pid_t start(char **argv, int in, int out, const char *outfile) {
    pid_t pid = fork();
    if (pid == 0) {
        if (in >= 0)  dup2(in, 0);                      /* descriptor 0 now points where 'in' points */
        if (out >= 0) dup2(out, 1);                     /* descriptor 1 now points where 'out' points */
        if (outfile) {
            int fd = open(outfile, O_WRONLY | O_CREAT | O_TRUNC, 0644);
            dup2(fd, 1);
            close(fd);
        }
        if (pipefd[0] >= 0) { close(pipefd[0]); close(pipefd[1]); }   /* drop the spare copies */
        execvp(argv[0], argv);
        perror(argv[0]);
        _exit(127);
    }
    return pid;
}

int main(void) {
    char line[1024];
    for (;;) {
        printf("mini$ ");
        fflush(stdout);
        if (!fgets(line, sizeof line, stdin)) break;

        char *bar = strchr(line, '|');
        char *argv1[64], *argv2[64], *out1, *out2;
        if (bar) *bar = '\0';                           /* cut the line in two at the | */
        if (parse(line, argv1, &out1) == 0) continue;
        if (!strcmp(argv1[0], "exit")) break;

        if (!bar) {
            pid_t a = start(argv1, -1, -1, out1);
            waitpid(a, NULL, 0);
        } else {
            if (parse(bar + 1, argv2, &out2) == 0) continue;
            if (pipe(pipefd) < 0) { perror("pipe"); continue; }   /* [0] = read end, [1] = write end */
            pid_t a = start(argv1, -1, pipefd[1], out1);
            pid_t b = start(argv2, pipefd[0], -1, out2);
            close(pipefd[0]);                           /* the parent does not use the pipe */
            close(pipefd[1]);
            pipefd[0] = pipefd[1] = -1;
            waitpid(a, NULL, 0);
            waitpid(b, NULL, 0);
        }
    }
    printf("\n");
    return 0;
}
```

Compare it with the story you read in `strace`. In `start()`, the child calls `dup2(in, 0)` and `dup2(out, 1)`: that is exactly the two `dup2` calls you saw. For `> file`, it opens the file and calls `dup2(fd, 1)`. In `main`, `pipe(pipefd)` makes the two ends, the first child gets the write end as its stdout, and the second child gets the read end as its stdin. Then every process closes the ends it does not use, which is what lets the reader see end of file. Try it:

```text
$ gcc -Wall -o mini-shell2 mini-shell2.c
$ ./mini-shell2
mini$ echo hello world > out1.txt
mini$ cat out1.txt
hello world
mini$ ls /etc | wc -l
142
mini$ echo hi there | tr a-z A-Z
HI THERE
mini$ cat access.log | wc -l
12
mini$ exit
```

(Your number for `/etc` will differ.) That is a shell with redirection and pipes, in about 60 lines. It has limits. It cannot handle a pipeline with three or more stages: `cat access.log | tr a-z A-Z | head -n 1` fails with `tr: extra operand '|'`, because the code cuts the line at the first `|` only. Fixing that is your challenge below.

## Lab

Answer each with one pipeline on `access.log`. The answers are hidden below.

1. How many requests came from `203.0.113.5`?
2. Which paths returned 404?
3. How many bytes were sent in total for status 200 only?
4. Which addresses caused a 500 error?
5. Print the log with the last number of each address replaced by `X` (so `203.0.113.5` becomes `203.0.113.X`).
6. Challenge: extend `mini-shell2` to allow any number of pipe stages. Hint: use a loop, and keep the read end of the previous pipe as the input of the next command.

<details>
<summary>Answers</summary>

1. `grep -c '^203.0.113.5 ' access.log` gives 4. (A dot in a pattern means "any character", so for strictness write `203\.0\.113\.5`.)
2. `awk '$9 == 404 {print $7}' access.log` gives `/about.html` and `/missing.png`.
3. `awk '$9 == 200 {s+=$10} END {print s}' access.log` gives 7737.
4. `awk '$9 == 500 {print $1}' access.log | sort -u` gives `203.0.113.9`.
5. `sed -E 's/([0-9]+\.[0-9]+\.[0-9]+)\.[0-9]+/\1.X/' access.log`. The part in `( )` is remembered and written back as `\1`.
6. Create a new pipe for each pair of neighbouring commands. Start command `i` with `in` set to the read end of pipe `i-1` and `out` set to the write end of pipe `i`. Close all spare ends in every child and in the parent.

</details>

## Mistakes people make

- Writing `sort file > file`. The shell empties the file **before** `sort` starts, so you sort nothing and lose the data. Write to a different file, then rename it.
- Forgetting that `uniq` only collapses neighbours. Always `sort` first.
- Sorting numbers as text. Use `sort -n` for numbers.
- Writing `2>&1 > file` and wondering why errors still reach the screen. The order matters.
- Forgetting single quotes around patterns and `awk` programs, so the shell rewrites them.
- Building a long pipeline all at once. Build it one stage at a time and look at the output of each.

## Checkpoint

1. Which descriptor does a program use for error messages?
2. Who implements `>`: the program or the shell? Which system call connects descriptor 1 to the file?
3. Why does `ls /x /etc/hostname > f 2>&1` put both lines in the file, but `ls /x /etc/hostname 2>&1 > f` does not?
4. A pipe has a buffer of 64 KiB. What happens when the writer produces data faster than the reader reads it?
5. When does a reader on a pipe get "end of file"?
6. Why does `mini-shell2` close `pipefd[0]` and `pipefd[1]` in the parent?

<details>
<summary>Answers</summary>

1. Descriptor 2, standard error.
2. The shell does, in the child between `fork` and `exec`. It opens the file and calls `dup2` to make descriptor 1 point to it. The program never knows.
3. Redirections are processed left to right. In the first form, `> f` runs first, so `2>&1` copies the file. In the second, `2>&1` copies the screen first and only then is stdout moved to the file.
4. The buffer fills, and the kernel puts the writer to sleep until the reader makes room. No data is lost.
5. When the pipe is empty and every copy of the write end has been closed.
6. If the parent kept its copy of the write end open, the reader would never see end of file, because one writer would still exist. It would wait for ever.

</details>

## What comes next

You can now join programs. The next step is to save a whole sequence of commands in a file and run it on demand. Part 9 is **shell scripting**: variables, decisions, loops, functions, and how to write scripts that fail safely. The scripts you write there will watch logs like this one.
