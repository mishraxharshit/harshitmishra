---
title: "Your lab, your first commands, and your first Linux programs"
date: 2026-11-24
category: "Linux Course"
tags: ["linux", "course", "shell", "labs"]
excerpt: "Set up a Linux machine you can break, learn how a command is built, then run the ideas from Part 2 yourself: system calls, your own cat, a raw assembly program, and a 512-byte boot sector."
series: "Linux from zero to your own tiny OS"
part: 3
draft: false
---
Parts 1 and 2 were thinking. This part is doing. You will set up a machine, type your first commands, and then run the things you only read about: a system call, a program written without any library, and a tiny program that the CPU runs before any operating system exists.

## Step 1. Pick a lab

You need a real Linux that you can break. Never practise on a machine that holds things you care about.

| Your computer | Best option | How |
|---|---|---|
| Windows 10 or 11 | A virtual machine. WSL 2 also works for most labs | VirtualBox with the Ubuntu Server 24.04 ISO: 2 CPUs, 4 GB RAM, 25 GB disk. For WSL, in PowerShell as administrator: `wsl --install -d Ubuntu`, then restart |
| Mac with an Apple chip | UTM or Multipass | Install it, then start Ubuntu Server (ARM). With Multipass: `multipass launch --name lab` |
| Mac with an Intel chip, or Linux | VirtualBox | The same VM as above |

A virtual machine is a pretend computer running inside your real one. Later parts touch disks, boot and the firewall, so a full virtual machine is the better lab. Take a **snapshot** before every part. If you wreck the system, restore the snapshot and carry on. Wrecking it is part of learning.

## Step 2. The prompt

Open the terminal. You will see something like this:

```text
alice@lab:~$
```

Read it as `user@machine:folder$`. The user is `alice`. The machine is named `lab`. The `~` means your home folder. The `$` means you are a normal user. A `#` in that place means you are **root**, the administrator, and every command can change anything.

In this course, when a line starts with `$`, that `$` is the prompt. Do not type it. The lines without `$` are the output you should see.

## Step 3. Your first commands

Type each one, press Enter, and read what comes back.

```text
$ whoami
alice
$ hostname
lab
$ pwd
/home/alice
$ date
Tue Nov 24 10:02:11 UTC 2026
$ uname -r
6.8.0-45-generic
$ cat /etc/os-release
PRETTY_NAME="Ubuntu 24.04.1 LTS"
NAME="Ubuntu"
VERSION_ID="24.04"
```

Your values will be different. What each command did:

- `whoami` prints your user name.
- `hostname` prints the machine's name.
- `pwd` prints the folder you are standing in ("print working directory").
- `date` prints the date and time.
- `uname -r` prints the version of the kernel. Remember from Part 2: the kernel is Linux itself.
- `cat /etc/os-release` prints the contents of a file. It tells you which distribution you run. `cat` means "show a file".

## Step 4. How a command is built

```text
ls -l /etc
```

Three words, separated by spaces:

| Word | Role | Meaning |
|---|---|---|
| `ls` | the command | the program to run: list files |
| `-l` | an option | changes how it behaves: long format |
| `/etc` | an argument | the thing to work on: this folder |

The pattern is `command [options] [arguments]`. Options come in two forms. Short ones have one dash and one letter: `-l`, `-a`. You can join them: `-la`. Long ones have two dashes and a word: `--all`, `--help`.

Three rules that save you hours:

1. **Spaces split words.** `echo a   b` prints `a b`, because the shell sees two words and puts one space between them. `echo "a   b"` keeps all three spaces, because quotes make it one word.
2. **Linux is case sensitive.** `ls` works. `LS` does not. `Notes.txt` and `notes.txt` are two different files.
3. **The command does not see what the shell changes.** The shell rewrites your line before it starts the program. Part 5 shows how far that goes.

## Step 5. Getting help without a search engine

Linux has its own manual.

```text
$ man ls
```

Inside the manual: arrow keys or space to move, `/word` to search, `n` for the next match, `q` to quit. A page begins with NAME, then SYNOPSIS, which shows the shape of the command. In `ls [OPTION]... [FILE]...`, square brackets mean "optional" and `...` means "can repeat". After that, DESCRIPTION lists every option.

Smaller helpers:

- `ls --help` prints a short summary.
- `type ls` tells you what the shell will really run. On Ubuntu it says `ls is aliased to 'ls --color=auto'`, so `ls` is a shortcut for another command.
- `type cd` says `cd is a shell builtin`. That means it lives inside the shell and has no file of its own.
- `which ls` prints the file that will run: `/usr/bin/ls`.

## Step 6. Keys that save hours

| Key | What it does |
|---|---|
| Tab | Finish a name. Press it twice to list the choices |
| Up and Down | Walk through earlier commands |
| Ctrl+R | Search earlier commands by typing a part of one |
| Ctrl+C | Stop the running command |
| Ctrl+D | End of input. On an empty prompt it logs you out |
| Ctrl+L | Clear the screen |
| Ctrl+A and Ctrl+E | Jump to the start or the end of the line |
| Ctrl+U and Ctrl+K | Delete to the start or to the end of the line |
| Ctrl+W | Delete the word before the cursor |

## Step 7. Install the lab tools

The labs below need four tools: a C compiler (`gcc`), `strace`, an assembler (`nasm`) and an emulator (`qemu`). Install them in one go.

```text
$ sudo apt update
$ sudo apt install -y build-essential strace nasm qemu-system-x86
```

`sudo` runs one command as administrator after asking for your own password. You will not see the letters while you type it. That is normal. Part 6 explains `sudo` fully. `apt` is the Ubuntu package manager, and `build-essential` is a bundle that includes `gcc` and `make`. If a later command says "command not found", the tool is missing, so install it.

## Lab A. Watch a system call happen

In Part 2 you read about `read` and `write`. Now see them. `strace` is a tool that runs a program and prints every system call it makes.

```text
$ echo hello > hello.txt
$ cat hello.txt
hello
$ strace -e trace=openat,read,write,close cat hello.txt
```

`echo hello > hello.txt` sends the output of `echo` into a file instead of the screen. Part 8 explains `>` properly. The strace output is long, because `cat` first loads some libraries. Look at the **last** lines:

```text
write(1, "hello\n", 6hello
)                  = 6
read(3, "", 131072)                     = 0
close(3)                                = 0
close(1)                                = 0
close(2)                                = 0
+++ exited with 0 +++
```

A few lines above them you will find `openat(AT_FDCWD, "hello.txt", O_RDONLY) = 3` and `read(3, "hello\n", 131072) = 6`. Now read the whole story:

1. `openat(... "hello.txt" ...) = 3`: the kernel opened the file and gave back descriptor 3.
2. `read(3, "hello\n", 131072) = 6`: `cat` asked for up to 131072 bytes and got 6.
3. `write(1, "hello\n", 6) = 6`: `cat` sent those 6 bytes to descriptor 1, the screen. The word `hello` shows up inside this line because strace and `cat` print on the same screen.
4. `read(3, "", 131072) = 0`: `cat` asked again. This time the answer is **0**. A read that returns 0 means "end of file, nothing more". That is how a program knows a file is finished.
5. `close(3)`, `close(1)`, `close(2)`: `cat` tidies up its descriptors, then exits with code 0.

## Lab B. Write your own `cat`

Now you will make the same program yourself. Make a file called `mini-cat.c`. Use `nano mini-cat.c` and type this:

```c
#include <fcntl.h>
#include <unistd.h>

int main(int argc, char **argv) {
    if (argc < 2) return 1;

    int fd = open(argv[1], O_RDONLY);
    if (fd < 0) return 2;

    char buf[4096];
    ssize_t n;
    while ((n = read(fd, buf, sizeof buf)) > 0)
        write(1, buf, n);

    close(fd);
    return 0;
}
```

Save with Ctrl+O, Enter, then exit with Ctrl+X. What every part means:

| Code | Meaning |
|---|---|
| `#include <fcntl.h>`, `<unistd.h>` | Load the names of the Linux calls `open`, `read`, `write` and `close` |
| `int main(int argc, char **argv)` | Every C program starts here. `argc` is how many words were typed. `argv` is the words themselves. `argv[0]` is the program name and `argv[1]` is the first argument |
| `if (argc < 2) return 1;` | No file name was given. Exit with code 1 |
| `open(argv[1], O_RDONLY)` | Ask the kernel to open the file for reading. Returns a descriptor, or a negative number on failure |
| `if (fd < 0) return 2;` | Opening failed. Exit with code 2 |
| `char buf[4096];` | A box of 4096 bytes to hold what we read |
| `read(fd, buf, sizeof buf)` | Ask for up to 4096 bytes. Returns how many bytes arrived. 0 means end of file |
| `write(1, buf, n)` | Send those `n` bytes to descriptor 1, the screen |
| `return 0;` | Exit with code 0, which means success |

Compile and run it:

```text
$ gcc -o mini-cat mini-cat.c
$ ./mini-cat hello.txt
hello
$ ./mini-cat nothing.txt
$ echo $?
2
$ ./mini-cat
$ echo $?
1
```

`gcc -o mini-cat mini-cat.c` turns your C into numbers the CPU understands (Part 1). The `./` means "the program in this folder". Every program ends with an **exit code**. The shell keeps the last one in `$?`. 0 means success. Anything else means a kind of failure, and you chose the numbers 1 and 2 yourself.

Now compare with the real `cat`:

```text
$ strace -e trace=openat,read,write,close ./mini-cat hello.txt
```

At the end you will see:

```text
openat(AT_FDCWD, "hello.txt", O_RDONLY) = 3
read(3, "hello\n", 4096)                = 6
write(1, "hello\n", 6hello
)                  = 6
read(3, "", 4096)                       = 0
close(3)                                = 0
+++ exited with 0 +++
```

It is the same story as `cat`. Two small differences: yours asks for 4096 bytes at a time, and the real `cat` asks for 131072. The real one also closes descriptors 1 and 2 before it leaves. You just rebuilt one of the oldest Linux commands, and you can see exactly what it asks the kernel for. Every command in Linux is a variation on this idea.

One more thing. You wrote `open`, but strace shows `openat`. Modern Linux uses `openat`, and the C library turns `open` into it. `AT_FDCWD` means "relative to the current folder".

## Lab C. A program with no library at all

In Part 2 you read an assembly program. Now run it. Create `hi.asm`:

```nasm
section .data
msg db "Hi", 10

section .text
global _start
_start:
    mov rax, 1
    mov rdi, 1
    mov rsi, msg
    mov rdx, 3
    syscall
    mov rax, 60
    xor rdi, rdi
    syscall
```

Build and run it:

```text
$ nasm -f elf64 hi.asm -o hi.o
$ ld -o hi hi.o
$ ./hi
Hi
$ echo $?
0
```

`nasm` is the assembler from Part 1: it turns the names into numbers and writes them into `hi.o`. `ld` is the linker. It wraps those numbers in a file format called **ELF**, which tells Linux where the program starts (the `_start` label) and where the data lives. Without that wrapper the kernel would not know what the file is.

Now look at what it asks the kernel for:

```text
$ strace ./hi
execve("./hi", ["./hi"], 0x7fff07880580 /* 27 vars */) = 0
write(1, "Hi\n", 3Hi
)                     = 3
exit(0)                                 = ?
+++ exited with 0 +++
```

`execve` is your shell starting the program. Then there are only two calls in the whole run: the `write` and the `exit` that you wrote yourself. The real `cat` made dozens of calls for libraries. This program made none of that. It talks to the kernel directly, and that is as close to the machine as a normal Linux program can be.

## Lab D. Your own boot sector

Now the big one. You will write the 512 bytes that a computer runs **before any operating system exists**, and boot a virtual machine with them. Create `boot.asm`:

```nasm
[bits 16]
[org 0x7c00]

start:
    xor ax, ax
    mov ds, ax
    mov si, msg

next:
    lodsb
    cmp al, 0
    je done
    mov dx, 0x3f8
    out dx, al
    jmp next

done:
    cli
hang:
    hlt
    jmp hang

msg db "Hello from my own boot sector!", 13, 10, 0

times 510 - ($ - $$) db 0
dw 0xaa55
```

What each part means:

| Code | Meaning |
|---|---|
| `[bits 16]` | The CPU wakes up in 16-bit mode, like an old 8086 chip. Write instructions for that mode |
| `[org 0x7c00]` | The firmware will place this code at address 0x7C00 (Part 2). Tell the assembler, so the addresses it computes are right |
| `xor ax, ax`, `mov ds, ax` | Set the data segment register to 0, so addresses start counting at box 0 |
| `mov si, msg` | Put the address of the text into register SI |
| `lodsb` | Load the byte at address SI into register AL, then add 1 to SI |
| `cmp al, 0`, `je done` | The text ends with a 0 byte. When we reach it, stop |
| `mov dx, 0x3f8`, `out dx, al` | Port 0x3F8 is the first serial port. `out` sends the byte in AL to that port. QEMU shows it in your terminal. It is the same idea as box 15 in the toy computer: write a number, and a device reacts |
| `cli`, `hlt`, `jmp hang` | Stop for ever |
| `msg db "...", 13, 10, 0` | The text, then a carriage return (13), a newline (10) and the ending 0 |
| `times 510 - ($ - $$) db 0` | Fill the rest with zeros until the file is 510 bytes long. `$` is the current position and `$$` is the start |
| `dw 0xaa55` | Write the two signature bytes. The CPU stores numbers with the small end first, so they land in the file as `55 AA` |

Assemble it and check the result:

```text
$ nasm -f bin boot.asm -o boot.bin
$ ls -l boot.bin
-rw-r--r-- 1 alice alice 512 Nov 24 10:40 boot.bin
$ xxd boot.bin | tail -2
000001e0: 0000 0000 0000 0000 0000 0000 0000 0000  ................
000001f0: 0000 0000 0000 0000 0000 0000 0000 55aa  ..............U.
```

`-f bin` means "write the raw numbers and nothing else". The file is exactly 512 bytes and the last two bytes are `55 aa`. `xxd` shows a file as hex, as you learned in Part 1. Now boot it:

```text
$ qemu-system-x86_64 -nographic -drive format=raw,file=boot.bin
SeaBIOS (version 1.16.3-debian-1.16.3-2)
...
Booting from Hard Disk..Hello from my own boot sector!
```

QEMU is a program that pretends to be a whole PC. It starts a firmware (SeaBIOS), which reads your 512 bytes, sees `55 AA`, and runs them. The line "Hello from my own boot sector!" came from your code. No operating system ran. **Your bytes were the whole software on that machine.**

To leave QEMU press Ctrl+A, then X. (The version number will differ on your system.)

### Bonus: write straight to screen memory

In Part 1 you read that the PC text screen is memory at address 0xB8000. If you have a desktop, try this. Create `boot_vga.asm`:

```nasm
[bits 16]
[org 0x7c00]

    mov ax, 0xb800
    mov es, ax
    mov byte [es:0], 'H'
    mov byte [es:1], 0x0f
    mov byte [es:2], 'i'
    mov byte [es:3], 0x0a
hang:
    hlt
    jmp hang

times 510 - ($ - $$) db 0
dw 0xaa55
```

Build it with `nasm -f bin boot_vga.asm -o boot_vga.bin` and run `qemu-system-x86_64 -drive format=raw,file=boot_vga.bin` in a window. You will see a white H and a green i in the top-left corner. In real mode the address is written as segment times 16 plus offset, so segment `0xB800` points at address `0xB8000`. The bytes alternate: character, colour, character, colour. If you are in a terminal only, you can check the memory instead. I ran this myself: asking QEMU to show the four bytes at 0xB8000 gave `48 0f 69 0a`, which is H, white, i, green. This is **memory-mapped I/O** from Part 1, on a real PC.

## Mistakes people make

- Copying the `$` from examples into the terminal.
- Forgetting case. `Desktop` is not `desktop`.
- Forgetting `./` before a program in the current folder. Without it the shell searches only a fixed list of folders.
- Running something copied from a web page without reading it. A command can delete your files as easily as list them.
- Practising on a machine that holds real data.
- Expecting `mini-cat` to report errors in words. It only returns a number. That is on purpose. Part 9 shows how scripts use these numbers.

## Checkpoint

1. In `ls -lh /var/log`, name the command, the options and the argument.
2. What is the difference between `#` and `$` in the prompt?
3. In the strace of `mini-cat`, the second `read` returns 0. What does that mean, and why does the program stop?
4. How does a program tell the shell that it failed? How do you read that?
5. Which line of `hi.asm` is the one that asks the kernel for help?
6. A boot sector must end with two bytes. Which ones, and how do you check them with `xxd`?
7. The boot program sends letters to port 0x3F8. Which idea from Part 1 does that remind you of?

<details>
<summary>Answers</summary>

1. Command `ls`. Options `-l` and `-h`, written together as `-lh`. Argument `/var/log`.
2. `$` means a normal user. `#` means root.
3. It means end of file: nothing more to read. The loop condition `n > 0` becomes false, so the loop ends.
4. By its exit code. 0 means success and anything else means failure. You read it with `echo $?` straight after the command.
5. The `syscall` instruction. The lines above it only fill in the registers.
6. `0x55` and `0xAA`. `xxd boot.bin | tail -1` should end with `55aa`.
7. Memory-mapped I/O. Writing a number to a special address (or port) talks to a device, just like box 15 in the toy computer.

</details>

## What comes next

You now have a machine, a feel for commands, and three programs of your own. Part 4 maps the filesystem, the tree where every file lives, and you will see how `open` finds a file by its path.
