---
title: "The filesystem: how Linux keeps your files"
date: 2026-11-24
category: "Linux Course"
tags: ["linux", "course", "filesystem"]
excerpt: "One tree, paths, inodes, and a look inside a real ext4 disk. You also write your own ls and a toy filesystem."
series: "Linux from zero to your own tiny OS"
part: 4
draft: false
---
In Part 1, memory was a row of numbered boxes. A disk is the same kind of thing: a very long row of numbered **blocks**, and each block holds some bytes. The disk itself does not know what a file is. It only knows "block 1291".

So who remembers that `report.txt` lives in block 1291, how long it is, and who owns it? That job belongs to the **filesystem**. This part shows you how Linux organises files, how to find your way around, and, most important, how it is built inside.

## The problem

Say you save a document. The system needs to answer three questions, and it must still answer them after you switch the power off:

1. **Where** are the bytes of this document on the disk?
2. **What** is it called, and in which folder?
3. **Who** owns it, how big is it, and when was it changed?

A filesystem is a set of tables written on the disk itself that answer these questions. When Linux starts, the kernel reads those tables. When you save a file, the kernel updates them.

## One tree

Windows gives every disk a letter. Linux has **one tree** that starts at `/`, called the root directory. A second disk does not get a letter. It is attached to some folder of the tree (Part 11 shows how). This is the layout that almost every distribution shares:

| Directory | What lives there | Example |
|---|---|---|
| `/home` | One folder per user | `/home/alice` |
| `/root` | The home folder of the root user | |
| `/etc` | Settings for the whole system, mostly plain text | `/etc/ssh/sshd_config` |
| `/bin`, `/usr/bin` | Commands everybody can run. `/bin` is usually a link to `/usr/bin` | `/usr/bin/ls` |
| `/sbin`, `/usr/sbin` | Commands for administration | `/usr/sbin/useradd` |
| `/usr` | Installed programs, libraries, shared data | |
| `/var` | Data that changes while the system runs: logs, caches | `/var/log/syslog` |
| `/tmp` | Scratch space, cleaned now and then | |
| `/dev` | Device files | `/dev/sda`, `/dev/null` |
| `/proc` | A live view of processes and the kernel | `/proc/uptime` |
| `/boot` | The kernel and the bootloader files | |
| `/srv`, `/opt`, `/mnt`, `/media` | Service data, optional software, temporary attachments | |

Now play with it. Click a folder to see what it is for, its absolute path, and its path from your current directory. Then press the button to move the green current directory somewhere else and watch the relative paths change.

```viz3d
filetree
```

## Paths: two ways to say where

An **absolute path** starts with `/` and means the same thing from anywhere: `/home/alice/lab`. A **relative path** does not start with `/`. It is read from the folder you are standing in. Four shortcuts help:

- `.` means the current folder.
- `..` means the parent folder, one step up.
- `~` means your home folder.
- `cd -` goes back to the folder you were in before.

If you stand in `/home/alice`, then `lab` means `/home/alice/lab`, `..` means `/home`, and `../../etc` means `/etc`. You just did that with the 3D tree.

## Moving around

```text
$ pwd
/home/alice
$ cd /etc
$ pwd
/etc
$ cd ..
$ cd ~
$ cd -
/
```

`cd ..` took you from `/etc` to `/`. `cd ~` took you home. `cd -` returned to `/` and printed it. `pwd` always tells you where you are. Use it often.

## Seeing what is in a folder

`ls` lists a folder. These options matter most:

| Option | Meaning |
|---|---|
| `-l` | Long format, one line per file with details |
| `-a` | Include hidden names, the ones that start with a dot |
| `-h` | Human-readable sizes (with `-l`) |
| `-t` | Newest first |
| `-S` | Largest first |
| `-R` | Go into every folder below |
| `-d` | Show the folder itself, not what is inside |
| `-i` | Show inode numbers (you will see why soon) |

Make a practice folder and look at it:

```text
$ mkdir -p ~/lab/{docs,logs,scripts}
$ cd ~/lab
$ touch docs/a.txt docs/b.txt logs/app.log
$ echo "hello world" > notes.txt
$ ls -l
total 16
drwxr-xr-x 2 alice alice 4096 Dec  1 04:16 docs
drwxr-xr-x 2 alice alice 4096 Dec  1 04:16 logs
-rw-r--r-- 1 alice alice   12 Dec  1 04:16 notes.txt
drwxr-xr-x 2 alice alice 4096 Dec  1 04:16 scripts
```

`mkdir -p` makes folders and any missing parents. `{docs,logs,scripts}` is a trick of the shell: it becomes three words before `mkdir` even starts. Your dates and names will differ. Here is how to read one line:

| Part | Meaning |
|---|---|
| `drwxr-xr-x` | The first letter is the type: `d` for a folder, `-` for a normal file. The other nine are permissions. Part 6 decodes them |
| `2` | Link count. Wait for the inode section below |
| `alice alice` | The owner and the group |
| `4096` | Size in bytes |
| `Dec  1 04:16` | When it was last changed |
| `docs` | The name |

The `total 16` at the top is the disk space used, in KiB. Each of the three folders takes one 4 KiB block, and `notes.txt` takes one more: 4 + 4 + 4 + 4 = 16.

To draw the whole tree, install `tree` with `sudo apt install -y tree`, then run it:

```text
$ tree ~/lab
/home/alice/lab
|-- docs
|   |-- a.txt
|   `-- b.txt
|-- logs
|   `-- app.log
|-- notes.txt
`-- scripts

3 directories, 4 files
```

Names that start with a dot are hidden from a plain `ls`. Your home folder holds several, such as `.bashrc`, which the shell reads when it starts. They are ordinary files. Names are case sensitive: `Notes.txt` and `notes.txt` are two files. A name may contain spaces, but the shell splits words at spaces, so `cp my file.txt x` means three arguments. Write `"my file.txt"` in quotes, or use `-` and `_` instead of spaces.

## Inside: names and inodes

Now the important part. Where do the three answers (where, what, who) live on disk?

Linux splits a file in two:

- The **name** lives in a **directory**. A directory is only a table: name on the left, a number on the right. The number is an **inode number**.
- The **inode** is a small record on the disk. It stores everything about the file except its name: the owner, the permissions, the size, the times, and **where the data blocks are**.

Ask for the record of your file:

```text
$ stat ~/lab/notes.txt
  File: notes.txt
  Size: 12        	Blocks: 8          IO Block: 4096   regular file
Device: 254,0	Inode: 507935      Links: 1
Access: (0644/-rw-r--r--)  Uid: ( 1001/   alice)   Gid: ( 1002/   alice)
Modify: 2026-12-01 04:16:31.203476811 +0000
```

Everything here came from the inode: `Size` 12 bytes, `Inode` number 507935, the permissions `0644`, the owner. `Blocks: 8` counts 512-byte sectors. Twelve bytes still use a whole 4096-byte block, which is eight sectors. `Links: 1` says how many names point to this inode. In Part 5 you will make a second name and watch that number change.

## Look inside a real filesystem

Words are not proof. Let us open a real one. The trick: a filesystem can live inside an ordinary file. You will build one, put a file in it, and read its tables.

```text
$ dd if=/dev/zero of=disk.img bs=1M count=16
$ mkfs.ext4 -q disk.img
$ echo "hello from inside the image" > hello.txt
$ debugfs -w -R "write hello.txt hello.txt" disk.img
Allocated inode: 12
```

`dd` made a file of 16 MiB filled with zeros. That is our pretend disk. `mkfs.ext4` wrote an **ext4** filesystem on it. ext4 is the default filesystem of most Linux systems. `debugfs` is a tool that opens a filesystem image and works on its tables. Now read them:

```text
$ debugfs -R "ls -l" disk.img
      2   40755 (2)      0      0    4096  1-Dec-2026 04:16 .
      2   40755 (2)      0      0    4096  1-Dec-2026 04:16 ..
     11   40700 (2)      0      0   16384  1-Dec-2026 04:16 lost+found
     12  100644 (1)      0      0      28  1-Dec-2026 04:16 hello.txt
```

This is a directory table. The first column is the inode number, the last is the name. Our file got inode **12**. Inode 2 is always the root directory, and inode 11 is a folder ext4 creates for repairs. Now the inode itself:

```text
$ debugfs -R "stat hello.txt" disk.img
Inode: 12   Type: regular    Mode:  0644   Flags: 0x80000
User:     0   Group:     0   Project:     0   Size: 28
Links: 1   Blockcount: 8
EXTENTS:
(0):1291
```

`Size: 28` is the length of our text. And the last line answers question 1: `EXTENTS (0):1291` means "the file's first block is physical block **1291** of this disk". An **extent** is "start here, this long". The data of `hello.txt` is stored at block 1291. You can find it yourself, because with 4096-byte blocks the block sits at byte 1291 × 4096 of the image.

One more proof. Every ext4 filesystem starts with a special area called the superblock, which begins at byte 1024. A magic number, `0xEF53`, sits 56 bytes into it. That is byte 1080 of the image:

```text
$ xxd -s 1080 -l 2 disk.img
00000438: 53ef                                     S.
$ file disk.img
disk.img: Linux rev 1.0 ext4 filesystem data, UUID=... (extents) (64bit) ...
```

The bytes are `53 ef`, not `ef 53`. The CPU stores a multi-byte number with the **small end first** ("little-endian"). It is the same effect you saw in Part 3, where `0xAA55` landed in the file as `55 AA`. The `file` command recognised ext4 by finding this very number. **A filesystem is just numbers in the blocks of a disk, with a convention about where to look.**

## What happens when you open a path

Now you can follow `open("/home/alice/lab/notes.txt")`, the call you used in `mini-cat` in Part 3:

1. The kernel starts at the root directory, inode 2.
2. It looks up the name `home` in that directory's table. The table says inode N. It loads that inode and checks you may enter it (Part 6).
3. It looks up `alice` in the table of `home`, then `lab` in the table of `alice`, then `notes.txt` in the table of `lab`.
4. The last lookup gives the inode of the file. The kernel checks the permissions and creates a **file descriptor** that points to it. That number is what `open` returns.

This is **path lookup**. In the Linux source it is the function `link_path_walk()` in `fs/namei.c`. The inode is the C structure `struct inode` in `include/linux/fs.h`. The ext4 version of the on-disk record is `struct ext4_inode` in `fs/ext4/ext4.h`. One line of path becomes a handful of table lookups.

## Everything is a file, in practice

```text
$ cat /proc/loadavg
0.00 0.00 0.00 1/84 103
$ cat /proc/uptime
1.51 0.16
$ echo "gone" > /dev/null
```

`/proc/loadavg` is not stored on any disk. The kernel makes the text at the moment you read it: three load averages (Part 7), "1 running of 84 total processes", and the last process ID given out. `/proc/uptime` shows the seconds since boot and the seconds the CPUs sat idle. `/dev/null` is a device that accepts everything and keeps nothing. They are all reached through the same `open`, `read` and `write` as a normal file. That is the virtual filesystem idea from Part 2.

## Build it 1: your own `ls`

Let us write the heart of `ls`. Create `mini-ls.c`:

```c
#include <dirent.h>
#include <stdio.h>
#include <sys/stat.h>

int main(int argc, char **argv) {
    const char *path = argc > 1 ? argv[1] : ".";
    DIR *d = opendir(path);
    if (!d) { perror(path); return 1; }

    struct dirent *e;
    while ((e = readdir(d)) != NULL) {
        char full[4096];
        snprintf(full, sizeof full, "%s/%s", path, e->d_name);

        struct stat st;
        if (stat(full, &st) < 0) continue;

        printf("%8lu  %04o  %8ld  %s\n",
               (unsigned long)st.st_ino, st.st_mode & 07777, (long)st.st_size, e->d_name);
    }
    closedir(d);
    return 0;
}
```

What it does: `opendir` opens a folder. `readdir` returns the next row of the directory table, one name at a time (until it returns `NULL`). `stat` asks the kernel for the inode of each name. Then we print the inode number, the permission bits in octal, the size and the name. Compile and run:

```text
$ gcc -Wall -o mini-ls mini-ls.c
$ ./mini-ls ~/lab
  507958  0755      4096  .
  507906  0777      4096  ..
  507959  0755      4096  docs
  507963  0755      4096  logs
  507966  0644        12  notes.txt
  507965  0755      4096  scripts
```

That is a directory table plus inodes, exactly what you read in `debugfs`. Look at what it asked the kernel:

```text
$ strace -e trace=getdents64 ./mini-ls ~/lab
getdents64(3, ... /* 6 entries */, 32768) = 160
getdents64(3, ... /* 0 entries */, 32768) = 0
```

`getdents64` ("get directory entries") is the system call behind `readdir`. The first call returned 6 entries in 160 bytes. The second returned 0, which means the end of the directory, just like a `read` returning 0 at the end of a file.

## Build it 2: a toy filesystem

Now the real test of understanding: build a filesystem. Ours will be tiny and silly, but it uses the same idea. The "disk" is a file called `tiny.img`.

- **Block 0** (the first 512 bytes) is the directory. It holds 16 slots. Each slot is 32 bytes: a 24-byte name, a 4-byte start block and a 4-byte size.
- **Blocks 1, 2, 3 ...** hold file data. A file is stored in a row of blocks. The directory slot says where it starts and how long it is.

Create `tinyfs.c`:

```c
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define BLOCK 512
#define SLOTS 16
#define IMG   "tiny.img"

struct entry { char name[24]; uint32_t start; uint32_t size; };  /* 32 bytes */
static struct entry dir[SLOTS];                                  /* 16 x 32 = one block */

static void load(void) {
    FILE *f = fopen(IMG, "rb");
    if (!f) { perror(IMG); exit(1); }
    if (fread(dir, sizeof dir, 1, f) != 1) exit(1);
    fclose(f);
}
static void save(void) {
    FILE *f = fopen(IMG, "r+b");
    fwrite(dir, sizeof dir, 1, f);
    fclose(f);
}

int main(int argc, char **argv) {
    if (argc >= 2 && !strcmp(argv[1], "format")) {
        memset(dir, 0, sizeof dir);
        FILE *f = fopen(IMG, "wb");
        fwrite(dir, sizeof dir, 1, f);
        fclose(f);
        return 0;
    }
    load();

    if (argc >= 2 && !strcmp(argv[1], "ls")) {
        for (int i = 0; i < SLOTS; i++)
            if (dir[i].name[0])
                printf("%-12s start block %u, %u bytes\n", dir[i].name, dir[i].start, dir[i].size);

    } else if (argc >= 4 && !strcmp(argv[1], "put")) {
        FILE *in = fopen(argv[3], "rb");
        if (!in) { perror(argv[3]); return 1; }
        static char data[65536];
        size_t n = fread(data, 1, sizeof data, in);
        fclose(in);

        int slot = -1; uint32_t next = 1;                /* block 0 is the directory */
        for (int i = 0; i < SLOTS; i++) {
            if (!dir[i].name[0]) { if (slot < 0) slot = i; continue; }
            uint32_t end = dir[i].start + (dir[i].size + BLOCK - 1) / BLOCK;
            if (end > next) next = end;
        }
        if (slot < 0) { fprintf(stderr, "directory full\n"); return 1; }

        FILE *f = fopen(IMG, "r+b");
        fseek(f, (long)next * BLOCK, SEEK_SET);
        fwrite(data, 1, n, f);
        fclose(f);

        strncpy(dir[slot].name, argv[2], sizeof dir[slot].name - 1);
        dir[slot].start = next;
        dir[slot].size = (uint32_t)n;
        save();

    } else if (argc >= 3 && !strcmp(argv[1], "cat")) {
        for (int i = 0; i < SLOTS; i++)
            if (!strcmp(dir[i].name, argv[2])) {
                FILE *f = fopen(IMG, "rb");
                fseek(f, (long)dir[i].start * BLOCK, SEEK_SET);
                static char buf[65536];
                size_t n = fread(buf, 1, dir[i].size, f);
                fwrite(buf, 1, n, stdout);
                fclose(f);
                return 0;
            }
        fprintf(stderr, "%s: not found\n", argv[2]);
        return 1;
    }
    return 0;
}
```

Read it slowly. The directory is an array of `struct entry`. `put` finds the first free slot, finds the first free block after the last file, writes the data there, and fills the slot with the name, start block and size. `cat` finds the name in the table, jumps to its start block and reads `size` bytes. Try it:

```text
$ gcc -Wall -o tinyfs tinyfs.c
$ echo "first file" > one.txt
$ echo "second, a bit longer file" > two.txt
$ ./tinyfs format
$ ./tinyfs put one.txt one.txt
$ ./tinyfs put two.txt two.txt
$ ./tinyfs ls
one.txt      start block 1, 11 bytes
two.txt      start block 2, 26 bytes
$ ./tinyfs cat two.txt
second, a bit longer file
```

Now look at your own disk with `xxd`, as you did with ext4:

```text
$ xxd -l 64 tiny.img
00000000: 6f6e 652e 7478 7400 0000 0000 0000 0000  one.txt.........
00000010: 0000 0000 0000 0000 0100 0000 0b00 0000  ................
00000020: 7477 6f2e 7478 7400 0000 0000 0000 0000  two.txt.........
00000030: 0000 0000 0000 0000 0200 0000 1a00 0000  ................
$ xxd -s 512 -l 16 tiny.img
00000200: 6669 7273 7420 6669 6c65 0a00 0000 0000  first file......
```

The first 32 bytes are slot 0. You can read `one.txt` in the text column. Then comes `0100 0000`, which is the start block 1 (little-endian again), and `0b00 0000`, the size 11 (0x0b). The data of the first file starts at byte 512, the second at byte 1024. **You built the same mechanism as ext4**: a table that maps a name to a place and a length. ext4 adds inodes, folders inside folders, a map of free blocks, permissions, and a journal that survives power cuts. Yours does none of that, and that is fine. In the last part of this course, your tiny OS will carry a version of this filesystem.

## Lab: walk the tree

Do these using relative paths only, and check each one with `pwd`:

1. From `~/lab/docs`, go to `~/lab/logs` using `..`.
2. From anywhere, go to `/etc/ssh` with one command.
3. From `/var/log`, list `~/lab/scripts` using a path that starts with `~`.
4. Run `ls -i ~/lab` and then `ls -i ~/lab/docs`. Are any two inode numbers the same? Why not?

## Mistakes people make

- Using `cd` on a name with spaces, without quotes.
- Thinking `/home` is the place you work in. Your space is `/home/yourname`.
- Mixing up `/` (the root of the tree) and `/root` (the home of the root user).
- Believing that a file name is stored inside the file. It is stored in the directory.
- Editing things under `/proc` as if they were stored data. They are produced on demand.

## Checkpoint

1. You are in `/var/log`. Write the relative path to `/etc/ssh`.
2. What does `cd -` do?
3. What does an inode store, and what does it not store?
4. In `tinyfs`, what two numbers does a directory slot keep besides the name?
5. The ext4 magic number is `0xEF53`. Why do you see `53 ef` in `xxd`?
6. Where does a second disk appear in the tree?

<details>
<summary>Answers</summary>

1. `../../etc/ssh`
2. It returns to the previous folder and prints its path.
3. It stores the owner, permissions, size, times and where the data blocks are. It does not store the name. The name is in the directory.
4. The start block and the size.
5. The CPU writes multi-byte numbers with the small end first (little-endian), so the low byte `53` comes before `ef`.
6. Not as a letter. It is attached ("mounted") at a folder of your choice. Part 11 shows how.

</details>

## What comes next

Now you can find files and you know how they are stored. Part 5 changes them: create, copy, move, delete, find, link and archive. You will also see why `mv` is nearly instant and `rm` does not erase anything.
