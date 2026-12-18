---
title: "Files in motion: create, move, find, link, archive"
date: 2026-11-24
category: "Linux Course"
tags: ["linux", "course", "files"]
excerpt: "Every everyday file command, what the shell does to your line before the command runs, and what really happens inside when you move or delete a file."
series: "Linux from zero to your own tiny OS"
part: 5
draft: false
---
In Part 4 you learned that a file is an inode, and that its name lives in a directory table. Now you will change things: create, copy, move, delete. Because you know the tables, you will understand why some commands are instant and some are not.

## The problem

You will type commands like `mv`, `rm` and `cp` thousands of times. People who only memorise them get hurt, usually by `rm`. People who know what each command does to the tables are safe. So for every command below, we also look at what it asks the kernel for.

## Create, copy, move, remove

| Command | What it does |
|---|---|
| `mkdir -p a/b/c` | Create folders, parents included |
| `touch f.txt` | Create an empty file, or update the time of an existing one |
| `cp src dst` | Copy a file |
| `cp -r dir dst` | Copy a folder and everything in it |
| `cp -a dir dst` | Copy a folder and keep permissions, owner and times |
| `cp -i src dst` | Ask before overwriting |
| `mv a b` | Rename `a` to `b`, or move it if `b` is a folder |
| `rm f.txt` | Delete a file |
| `rm -r dir` | Delete a folder and everything in it |
| `rmdir dir` | Delete a folder only if it is empty |

### What `mv` and `rm` really do

Run `strace` on them (you used it in Part 3):

```text
$ echo x > aa
$ strace -e trace=renameat2 mv aa bb
renameat2(AT_FDCWD, "aa", AT_FDCWD, "bb", RENAME_NOREPLACE) = 0
$ strace -e trace=unlinkat rm bb
unlinkat(AT_FDCWD, "bb", 0)             = 0
```

`mv` made one system call: `renameat2`. It changed a name in a directory table. The inode did not change and **no data was copied**. That is why moving a 10 GB file inside one disk takes no time. When the target is on a different disk, a rename is impossible (the other disk has its own inode table), so `mv` copies the data and then deletes the original. Now you see why that one is slow.

`rm` made one system call: `unlinkat`. It removed a **name** from the table and lowered the inode's link count by one. When the link count reaches zero, and no process still has the file open, the kernel marks the inode and its blocks as free. The bytes are not wiped. They stay there until something overwrites them. That is why "deleted" files can sometimes be recovered, and why `rm` on a secret file does not make it vanish from the disk.

In the Linux source these are `do_renameat2()` and `do_unlinkat()`, both in `fs/namei.c`.

## Wildcards: the shell works before the command does

Here is the idea that explains most "weird" behaviour. When you press Enter, the **shell** reads your line first and **rewrites** it. Only then does it start the command, with the rewritten words. The command never sees what you typed.

The most common rewrite is the **wildcard**, also called a **glob**:

| Pattern | Matches |
|---|---|
| `*` | Any number of characters, including none |
| `?` | Exactly one character |
| `[abc]` | One of the listed characters |
| `[0-9]` | One character from the range |

Try it yourself. Type patterns and watch what `echo` really receives. Click the quotes box and see what changes.

```sim
glob
```

Now do it in the terminal. Make a folder with these files:

```text
$ mkdir ~/play && cd ~/play
$ touch a.txt b.txt c.log notes.md Report.TXT data1.csv data2.csv data10.csv .hidden
$ echo *.txt
a.txt b.txt
$ echo "*.txt"
*.txt
$ echo data?.csv
data1.csv data2.csv
$ echo data[0-9].csv
data1.csv data2.csv
$ echo data*.csv
data1.csv data10.csv data2.csv
$ echo .*
.hidden
$ echo file{1,2,3}.md
file1.md file2.md file3.md
$ echo *.nothing
*.nothing
```

Read these slowly:

- `echo *.txt` printed two names. `echo` never saw the star. The shell replaced `*.txt` with `a.txt b.txt` first. So `rm *.txt` really runs `rm a.txt b.txt`. This is why you must look before you delete.
- With quotes, the shell leaves the star alone.
- `data?.csv` does not match `data10.csv`, because `?` is exactly one character.
- `data*.csv` shows `data1.csv data10.csv data2.csv`. The shell sorts names character by character, so `1` comes before `10`, and `10` comes before `2`. The exact order can change with your language settings.
- `.*` shows only `.hidden`. Names that start with a dot are skipped by `*`. (On older shells, `.*` also shows `.` and `..`.)
- The braces `{1,2,3}` do not look at files at all. They only **generate** words.
- When nothing matches, bash leaves the pattern as it is. That is how a typo can run a command on a file literally named `*.nothing`.

There are three kinds of quotes:

- **Single quotes** keep everything exactly as typed.
- **Double quotes** keep everything, except that `$name` is replaced by its value.
- A **backslash** keeps the one character after it.

```text
$ name=alice
$ echo '$name'
$name
$ echo "$name"
alice
```

`name=alice` stores a value (no spaces around the `=`). `$name` reads it back. Part 9 builds a whole language on this.

## Reading files

| Command | What it does |
|---|---|
| `cat f` | Print the whole file |
| `less f` | Page through it. Space goes forward, `b` back, `/word` searches, `q` quits |
| `head -n 5 f` | The first 5 lines |
| `tail -n 5 f` | The last 5 lines |
| `tail -f f` | Keep showing new lines as they arrive. Stop with Ctrl+C |
| `wc f` | Count lines, words and bytes |
| `file f` | Say what kind of data is in the file |

```text
$ echo "hello world" > wc1.txt
$ wc wc1.txt
 1  2 12 wc1.txt
```

One line, two words, 12 bytes: eleven letters and the newline at the end. And you can look at the exact bytes with `xxd`, as in Part 1:

```text
$ printf 'Hi\n' > h.txt
$ xxd h.txt
00000000: 4869 0a                                  Hi.
```

`48` is H, `69` is i, and `0a` is the newline. A text file is just those numbers.

## Editing

Two editors exist on almost every server. **nano** is simple: type to edit, Ctrl+O saves (then Enter), Ctrl+X exits. **vim** has modes, which is why people get stuck in it. Learn this survival set:

| Keys | Meaning |
|---|---|
| `i` | Insert mode: now typing works |
| `Esc` | Back to normal mode |
| `:w` then Enter | Save |
| `:wq` | Save and quit |
| `:q!` | Quit without saving |
| `dd`, `yy`, `p` | Delete a line, copy a line, paste |
| `u` | Undo |
| `/text` then `n` | Search, next match |

## Finding files

`find WHERE TESTS ACTION` walks a folder tree and tests every entry.

```text
$ mkdir -p sub/deep
$ echo big > sub/deep/x.log
$ truncate -s 2M sub/big.bin
$ find . -name "*.log"
./c.log
./sub/deep/x.log
$ find . -type d
.
./sub
./sub/deep
$ find . -type f -size +1M
./sub/big.bin
$ find . -name "*.log" -exec ls -l {} \;
-rw-r--r-- 1 alice alice 0 Dec  1 04:16 ./c.log
-rw-r--r-- 1 alice alice 4 Dec  1 04:16 ./sub/deep/x.log
```

`-name` tests the name. `-type f` means files and `-type d` means folders. `-size +1M` means bigger than 1 MiB. `-mtime -1` means changed within the last day. `-exec ... {} \;` runs a command for every match, with `{}` replaced by the file name and `\;` ending the command.

Notice that the pattern is in quotes: `"*.log"`. Without quotes the **shell** would expand the star first, in the current folder, and `find` would receive the wrong words. This is the wildcard idea again.

## Links: two names, one file

In Part 4, `stat` showed `Links: 1`. Make it 2:

```text
$ echo data > orig.txt
$ ln orig.txt hard.txt
$ ln -s orig.txt soft.txt
$ ls -li orig.txt hard.txt soft.txt
507987 -rw-r--r-- 2 alice alice 5 Dec  1 04:16 hard.txt
507987 -rw-r--r-- 2 alice alice 5 Dec  1 04:16 orig.txt
507988 lrwxrwxrwx 1 alice alice 8 Dec  1 04:16 soft.txt -> orig.txt
```

`orig.txt` and `hard.txt` have the **same inode number**, and the link count is 2. They are two names in the directory table for one inode. That is a **hard link**. `soft.txt` has its own inode. It is a tiny file whose content is the text `orig.txt`: a path. That is a **symbolic link**.

Now delete the original name and read both:

```text
$ rm orig.txt
$ cat hard.txt
data
$ cat soft.txt
cat: soft.txt: No such file or directory
$ stat -c "%n links=%h" hard.txt
hard.txt links=1
```

The data lives on, because the inode still has one name, and the link count dropped to 1. The symbolic link broke, because the path inside it now points to nothing. A hard link cannot cross to another disk, and cannot point at a folder. A symbolic link can do both. In the source: `do_linkat()` in `fs/namei.c`.

## Archives

`tar` packs many files into one. `gzip` compresses it.

```text
$ mkdir -p notes/{work,personal}
$ echo a > notes/work/todo.md; echo b > notes/personal/ideas.md; echo c > notes/readme.txt
$ tar -czf notes.tar.gz notes
$ tar -tzf notes.tar.gz
notes/
notes/readme.txt
notes/work/
notes/work/todo.md
notes/personal/
notes/personal/ideas.md
$ mkdir restore
$ tar -xzf notes.tar.gz -C restore
$ diff -r notes restore/notes && echo identical
identical
```

The flags: `c` create, `x` extract, `t` list, `z` use gzip, `f` the archive name comes next, `-C dir` go to that folder first. `diff -r` compares two trees. It prints nothing when they are the same.

## Build it: your own `cp`

You made `cat`. Now `cp`. Create `mini-cp.c`:

```c
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>

int main(int argc, char **argv) {
    if (argc < 3) return 1;

    int in = open(argv[1], O_RDONLY);
    if (in < 0) return 2;

    struct stat st;
    fstat(in, &st);                                   /* ask for the source's permissions */

    int out = open(argv[2], O_WRONLY | O_CREAT | O_TRUNC, st.st_mode & 0777);
    if (out < 0) return 3;

    char buf[4096];
    ssize_t n;
    while ((n = read(in, buf, sizeof buf)) > 0)
        write(out, buf, n);

    close(in);
    close(out);
    return 0;
}
```

The new pieces: `fstat` reads the inode of the open file (that is where the permissions are). `O_CREAT` creates the destination if it does not exist. `O_TRUNC` empties it if it does. The third argument of `open` gives the permissions for a new file. Try it:

```text
$ gcc -Wall -o mini-cp mini-cp.c
$ echo "copy me" > src.txt
$ chmod 640 src.txt
$ ./mini-cp src.txt dst.txt
$ cat dst.txt
copy me
$ ls -l src.txt dst.txt
-rw-r----- 1 alice alice 8 Dec  1 04:17 dst.txt
-rw-r----- 1 alice alice 8 Dec  1 04:17 src.txt
```

Both files have the same permissions, `640`. A real `cp` does more (folders, links, errors), but this is its core: **open, read, write, close**.

## Lab: a small notes system

1. Create `~/notes/work` and `~/notes/personal`. Put five files with different extensions in them, including a few `.md` files.
2. With one `find` command, list every `.md` file changed in the last day.
3. Copy `~/notes` to `~/notes_backup` with `cp -a`. Delete one file from `~/notes`. Restore it from the backup.
4. Pack `~/notes` into a compressed archive, list its content, extract it into `/tmp`, and prove with `diff -r` that nothing changed.
5. Make a hard link and a symbolic link to one of your notes. Delete the original. Explain what happened to each one, using the words "inode" and "link count".
6. Use `strace -e trace=renameat2 mv ...` once to rename a file, and once to move it between folders. Is it still one call?

## Mistakes people make

- Running `rm` with a wildcard without looking at the match first. Run `ls` with the same pattern.
- Forgetting `-r` when copying or deleting a folder.
- Typing `find -name *.txt` without quotes.
- Thinking a symbolic link keeps data safe. It only holds a path.
- Thinking `rm` erases the data. It removes a name.

## Checkpoint

1. What words does `rm *.txt` actually receive?
2. Why is `mv` between two folders on the same disk instant, but slow between two disks?
3. A file has two hard links. You run `rm` on one name. What happens to the data?
4. Write a `find` command for files bigger than 10 MiB under `/var`.
5. In `mini-cp`, what does `O_TRUNC` do?
6. Why does `echo *.nothing` print `*.nothing`?

<details>
<summary>Answers</summary>

1. The list of names the shell found, for example `a.txt b.txt`. The star is gone before `rm` runs.
2. On one disk it only changes a name in a directory table (`renameat2`). Between two disks the data must be copied to the other disk and the original deleted.
3. Nothing is lost. The link count goes from 2 to 1 and the data stays, reachable through the other name.
4. `find /var -type f -size +10M`
5. If the destination already exists, it is emptied (cut to length 0) before writing.
6. Nothing matched, so bash leaves the pattern unchanged and `echo` prints it.

</details>

## What comes next

Files have owners and permissions. You have seen them in every `ls -l` and in `stat`, but you have not decoded them. Part 6 does that, and then you will build a shared folder for two users and break it on purpose.
