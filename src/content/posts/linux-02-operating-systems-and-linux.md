---
title: "Why every computer needs an operating system, and how it wakes up"
date: 2026-11-24
category: "Linux Course"
tags: ["linux", "course", "fundamentals"]
excerpt: "What goes wrong without an operating system, what the kernel does, how a system call works, and what happens between the power button and your first prompt."
series: "Linux from zero to your own tiny OS"
part: 2
draft: false
---
In Part 1 you built a toy computer. It ran one program, and it trusted that program completely. Real computers cannot work like that. Let us see why.

## The problem: many programs, one machine

Imagine two programs in the toy computer. Program P1 uses boxes 0 to 5. Program P2 is written by someone else and also wants boxes 4 to 9. If P2 stores a number into box 4 while P1 is still using that box as an instruction, P1 is broken, and nobody tells it. P1 will now run a wrong instruction.

That is only one problem. Put four questions to any machine that runs many programs:

1. There is one CPU. Who gets it next, and for how long?
2. Who owns which boxes of memory, and who stops a program from touching boxes that are not its own?
3. Every disk, screen and network card works differently. Who knows how each one works, so that programs do not have to?
4. Who decides which user may read which file?

The program that answers all four is the **operating system**, or OS.

## What an operating system does

**It shares the CPU.** The OS lets program A run for a few milliseconds. Then a hardware timer interrupts the CPU. The OS writes down A's registers, the PC and A from Part 1, in a notebook. It loads B's registers and lets B run. This switch is called a **context switch**. It happens thousands of times per second, so all the programs look like they run at the same time. The part of the OS that decides who runs next is the **scheduler**.

**It protects memory.** The CPU has a helper called the **MMU** (memory management unit). Every address a program uses is translated by the MMU before it reaches RAM, using a table the OS prepared for that program. The program thinks it owns all of memory, starting at box 0. In truth it can reach only the boxes the OS gave it. If it touches any other box, the CPU stops it with an error. On Linux you see that error as `Segmentation fault`. This idea is called **virtual memory**.

**It hides hardware.** A **driver** is the code that knows how to talk to one kind of device. Programs say "write these bytes". The driver turns that into the right numbers for the right chip.

**It organises storage.** The **filesystem** turns the raw blocks of a disk into named files and folders. Part 4 covers it.

**It enforces users and permissions.** Every file and every program belongs to someone. The OS checks that on every access. Part 6 covers it.

## Two modes: kernel and user

The CPU itself has privilege levels. In **kernel mode** every instruction works: talk to devices, change the MMU tables. In **user mode** some instructions are forbidden. If a program tries one, the CPU raises an error. On x86 these are called ring 0 and ring 3.

The core of the OS, the **kernel**, runs in kernel mode. Everything else runs in user mode: your programs, your shell, your web browser. That is what makes the protection real. A program cannot switch off the guard, because switching it off needs an instruction that user mode is not allowed to run.

## How a program asks for help: the system call

If programs run in user mode, how do they print a letter or read a file? They ask the kernel. A request from a program to the kernel is called a **system call**.

On a modern PC (x86-64) it works like this. The program puts a number in one register to say which service it wants. It puts the details in other registers. Then it runs one special instruction, `syscall`. The CPU switches to kernel mode and jumps to a fixed place that the kernel chose long ago. A program cannot jump into the middle of kernel code, because the entry point is fixed. The kernel checks the request, does the work, and goes back to the program.

Here is a complete Linux program that uses no libraries at all. It prints `Hi` with two system calls. You will build and run it in Part 3. Read it now, line by line.

```nasm
section .data
msg db "Hi", 10          ; the text: H, i, and a newline (code 10)

section .text
global _start
_start:
    mov rax, 1           ; which service: number 1 is "write"
    mov rdi, 1           ; first detail: write to file descriptor 1, the screen
    mov rsi, msg         ; second detail: the text is at this address
    mov rdx, 3           ; third detail: write 3 bytes
    syscall              ; ask the kernel

    mov rax, 60          ; which service: number 60 is "exit"
    xor rdi, rdi         ; exit code 0 (a number xor itself is always 0)
    syscall
```

Some system call numbers on x86-64 Linux:

| Number | Name | What it asks the kernel to do |
|---|---|---|
| 0 | read | Read bytes from an open file |
| 1 | write | Write bytes to an open file |
| 2 | open | Open a file |
| 3 | close | Close it |
| 57 | fork | Make a copy of this process |
| 59 | execve | Replace this process with another program |
| 60 | exit | End this process |

These numbers are written in the Linux source file `arch/x86/entry/syscalls/syscall_64.tbl`.

You met something new: **file descriptor 1**. When a program opens a file, the kernel gives back a small number that stands for that open file. Every process starts with three already open: **0** is standard input (the keyboard), **1** is standard output (the screen), and **2** is standard error (also the screen, for error messages). Part 8 builds the whole pipe system on these three numbers.

### What the kernel does when `write` arrives

This is a simplified path, with real names from the Linux source:

```text
syscall instruction
  -> entry_SYSCALL_64      (assembly, in arch/x86/entry/)
  -> do_syscall_64()       finds service number 1 in the table
  -> the write handler     (C code, in fs/read_write.c)
  -> vfs_write()           the "virtual filesystem" layer
  -> the write function of whatever owns descriptor 1
                           here: the terminal driver
```

The **VFS** is the layer that lets one `write` call work on a file, a terminal, a network connection or a pipe. Each of them supplies its own write function. This is the idea behind "everything is a file", and it is a few lines of design, not magic.

## The layers

Press the button and follow one `cat notes.txt` request down to the disk and back. Click each layer to read what it does.

```viz3d
layers
```

## How the computer wakes up

Here is a puzzle. The OS is a program. A program has to be loaded from the disk into memory before it can run. But who loads the first program, if no OS exists yet? The answer is a chain. Every link is a little bigger than the one before it, and each one loads the next. Step through the chain below.

```sim
boot
```

Two details deserve a second look.

First, the **boot sector**. On a BIOS machine, the firmware reads exactly the first 512 bytes of the disk into memory at address 0x7C00. It checks that the last two bytes are `0x55` and `0xAA`. If they are, the firmware trusts it and jumps to address 0x7C00. That means the CPU runs whatever bytes are there. Those 512 bytes are a complete program. You will write one yourself in Part 3.

Second, the kernel is loaded by a program called the **bootloader** (on most Linux machines, GRUB). The kernel starts at a C function called `start_kernel()` in the file `init/main.c`. When it finishes setting up, it starts the first process, PID 1, and from then on everything that runs is a descendant of that process.

## What Linux is

Linux is a **kernel**, and nothing more. Linus Torvalds started it in 1991. On its own it cannot give you a prompt or a single command. The commands you type, like `ls`, `cp` and `bash`, mostly come from the GNU project, which began in 1983. A **distribution**, or distro, packs the Linux kernel, those tools, a package manager, a start-up system and sensible defaults into something you can install.

| Family | Examples | Package tool | Package file |
|---|---|---|---|
| Debian | Debian, Ubuntu, Linux Mint | `apt` | `.deb` |
| Red Hat | RHEL, Fedora, Rocky, AlmaLinux | `dnf` | `.rpm` |
| Arch | Arch, Manjaro | `pacman` | `.pkg.tar.zst` |
| Alpine | Alpine | `apk` | `.apk` |

This course uses Ubuntu and Debian. When a Red Hat command is different, the text says so.

Linux runs most servers and nearly all cloud machines. It also runs Android phones, routers, TVs and supercomputers. The reasons are practical. It is free. It is stable. It is easy to script. You can manage it from far away. And you can read every line of it.

### A map of the Linux source code

The Linux source is a folder tree of C code. Every top-level folder is an idea you will meet in this course.

| Folder | What lives there | You will meet it in |
|---|---|---|
| `init/` | Start-up code, including `start_kernel()` | this part |
| `arch/x86/` | Code specific to the CPU: boot code, the system call entry point | this part, and your tiny OS |
| `kernel/` | The scheduler (`kernel/sched/`), `fork`, signals | Part 7 |
| `mm/` | Memory management and virtual memory | Part 7 |
| `fs/` | Filesystems and the file system calls | Parts 4 and 5 |
| `net/` | Networking | the networking part |
| `drivers/` | Device drivers. By far the biggest folder | the storage part |
| `security/` | Security frameworks such as AppArmor | the security part |

Read this table again when you finish the course. It will mean far more.

## Terminal, shell and kernel

These three are mixed up all the time.

- The **terminal** is the window that shows text and sends your keystrokes.
- The **shell** is a program running inside it. It reads the line you type, works out which program you mean, and asks the kernel to start it. The usual shell is `bash`. Others are `zsh` and `fish`.
- The **kernel** does the real work for every program.

The chain is: you, the terminal, the shell, the kernel, the hardware. The shell is only a program. You can replace it without touching anything else.

## Mistakes people make

- Saying "Linux is an operating system" and expecting every Linux to look the same. Distributions differ in tools and defaults. The kernel is the part they share.
- Treating the terminal and the shell as one thing. Closing the window ends the shell inside it.
- Learning commands without learning what they ask of the kernel. Once you know that a command asks the kernel to read a file, an "access denied" message makes immediate sense.
- Believing "the OS" is one program. It is a kernel, plus drivers, plus tools. The boundary is a choice, not a law.

## Checkpoint

1. Name the four questions that an operating system answers.
2. A program wants to read a file. Which part is allowed to touch the disk, and how does the program get the data?
3. What are file descriptors 0, 1 and 2?
4. What is the difference between Linux and Ubuntu?
5. Why can a normal program not damage the memory of another program?
6. The boot sector must end with two special bytes. Which ones, and why does the firmware check them?

<details>
<summary>Answers</summary>

1. Who gets the CPU, who owns which memory, who knows how each device works, and who may read which file.
2. Only the kernel. The program makes a system call such as `read`, and the kernel copies the data into the program's memory.
3. Standard input (keyboard), standard output (screen), standard error (screen, for errors).
4. Linux is the kernel. Ubuntu is a distribution: the Linux kernel plus tools, a package manager and defaults.
5. Each process has its own address space. The MMU translates every address using tables that only the kernel, running in kernel mode, can change.
6. `0x55` then `0xAA`. The firmware uses them as a simple sign that the disk really holds a boot program and not random data.

</details>

## What comes next

Part 3 gives you a Linux machine to break. You will learn how a command is built, and then you will run everything you read in this part: the system calls, the raw assembly program, and a 512-byte boot sector of your own.
