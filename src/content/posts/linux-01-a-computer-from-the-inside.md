---
title: "A computer, built from nothing"
date: 2026-11-24
category: "Linux Course"
tags: ["linux", "course", "fundamentals"]
excerpt: "Numbers, memory, and a tiny CPU you can step through by hand. Everything else in this course sits on top of these ideas."
series: "Linux from zero to your own tiny OS"
part: 1
draft: false
---
## Read this first

This course is for someone who has never opened a terminal. If that is you, you are in the right place. If you already know some Linux, you will still find the "why" that most guides skip.

Here is the promise. By the end you will use Linux the way a professional does. You will understand how every big part of it works inside. And you will build a very small operating system of your own that starts by itself, prints text, reads your keys and runs a tiny shell.

Be honest with yourself about one thing. Linux has tens of millions of lines of code. You will not rewrite it. What you will do is understand every big idea inside it, and build a small working version of each one. That is how people learn to make their own operating system.

How to read this course:

1. **Type everything.** When you see a command, type it. Do not copy and paste. Your fingers learn too.
2. **Predict, then run.** Before you press Enter, say what you think will happen. When you are wrong, that is where you learn the most.
3. **Explain it back.** After each part, explain the main idea to an imaginary friend in your own words. If you get stuck, read that section again.

Every part has the same shape: the problem first, then the idea, then a lab, then what happened, then common mistakes, then a checkpoint with answers. Part 1 needs no computer. You only need this page.

## Step 1. Everything is a number

Open any file on your computer: a photo, a song, a document, a game. Inside, it is only numbers. Why numbers?

A computer is made of tiny switches. A switch is either off or on. That is all the hardware can do. We write off as **0** and on as **1**. One switch is called a **bit**.

One bit can show only two things. That is not much. But put bits side by side and the number of patterns doubles with every bit you add:

| Bits | Different patterns |
|---|---|
| 1 | 2 |
| 2 | 4 |
| 3 | 8 |
| 8 | 256 |

Eight bits together are called a **byte**. A byte can hold 256 different patterns, which we read as the numbers 0 to 255.

### Counting with only 0 and 1

You count in tens because you have ten fingers. After 9 you run out of digits, so you write 10. A computer has only two digits, so it runs out after 1. This is how it counts to 7:

| Number | Binary |
|---|---|
| 0 | 000 |
| 1 | 001 |
| 2 | 010 |
| 3 | 011 |
| 4 | 100 |
| 5 | 101 |
| 6 | 110 |
| 7 | 111 |

Look at the right-most digit. It flips every step. The middle one flips every two steps. The left one flips every four. Each place is worth double the place on its right: 1, 2, 4, 8, 16, 32, 64, 128.

To read a binary number, add up the places that hold a 1. Take `01000001`:

| Place value | 128 | 64 | 32 | 16 | 8 | 4 | 2 | 1 |
|---|---|---|---|---|---|---|---|---|
| Bit | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |

Only the 64 place and the 1 place hold a 1. So the number is 64 + 1 = **65**.

### Numbers can mean letters

The number 65 on its own is only 65. But people agreed on a table that says: 65 means the letter A, 66 means B, 67 means C, and so on. Lowercase starts at 97: 97 is a, 98 is b. This table is called **ASCII**. The word `Hi` is stored as two bytes: 72 and 105.

Watch out for one trap, because it comes back later. The digit character `5` is not the number 5. In the table the character 5 has the code 53. They are different things. The number 5 is a quantity. The character '5' is a drawing of a digit, and that drawing has a code.

### Hexadecimal: a shorter way to write bytes

`01001000` is hard to read. So people write bytes in base 16, called **hexadecimal** or hex. Hex needs sixteen digits. After 0 to 9 it uses the letters a to f for ten to fifteen:

| Decimal | 10 | 11 | 12 | 13 | 14 | 15 |
|---|---|---|---|---|---|---|
| Hex | a | b | c | d | e | f |

Here is the trick: **one hex digit stands for exactly four bits**. So one byte is always exactly two hex digits. Split `01001000` into `0100` and `1000`. Those are 4 and 8, so the byte is `48` in hex. We write it `0x48`, where `0x` only says "this is hex". And 0x48 is 4 × 16 + 8 = 72, which is the letter H.

You will see hex everywhere in Linux: memory addresses, error dumps, file contents.

Everything else is numbers too. A colour is three bytes: how much red, green and blue. A photo is millions of colours in a row. A song is a long list of numbers that measure a sound. And a program is a list of numbers too. Remember that last one. It is the most important idea in this part.

## Step 2. Memory is a row of numbered boxes

Now we need a place to keep these bytes. That place is **memory**, also called **RAM**.

Picture a very long row of boxes. Each box holds exactly one byte. Every box has a number printed on it, starting at 0. That number is its **address**.

| Address | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Content | 48 | 69 | 00 | 7F | 20 | A1 |

Do not mix up the two numbers. The address says *which* box. The content says *what is inside*. It is like a house number and the person who lives in the house.

Only two things can be done with a box: **read** its content, or **write** a new content into it.

RAM is fast, but it forgets everything when the power goes off. Storage such as an SSD keeps its data without power, but it is much slower. We come back to this at the end of this part.

## Step 3. The CPU does one trick, forever

Memory only holds numbers. Something has to act on them. That is the **CPU**, the processor.

The CPU is far less clever than people think. It repeats the same three things, billions of times every second:

1. **Fetch.** Read the next instruction from memory.
2. **Decode.** Work out what that instruction means.
3. **Execute.** Do it.

An instruction is also just numbers sitting in memory. The CPU must remember where the next instruction is. It keeps that in a tiny box inside itself called the **program counter**, or **PC**. A tiny box inside the CPU is called a **register**. After every instruction the PC moves forward, so the CPU walks through memory, one instruction after another.

That is the whole machine. Now we build a toy version that is small enough to understand completely.

## Step 4. The toy computer

Our toy computer has 16 boxes of memory (addresses 0 to 15). Its CPU has two registers: the PC, and a register called **A** where it keeps the number it is working on. It understands six instructions. Each instruction takes two boxes: first the instruction number, then a value.

| Number | Name | What it does |
|---|---|---|
| 00 | HALT | Stop |
| 01 | LOAD | Put the value into A |
| 02 | ADD | Add the value to A |
| 03 | STORE | Copy A into the box whose address is the value |
| 04 | JUMP | The next instruction is in the box whose address is the value |
| 05 | LOAD from memory | Put the content of the box (given by the value) into A |

There is one more rule: **box 15 is wired to the screen**. When the CPU stores a number into box 15, the character with that code appears on the screen. We will see why this matters in a moment.

Here is a small program. It sits in boxes 0 to 9:

| Address | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|---|
| Content | 01 | 48 | 03 | 0F | 01 | 69 | 03 | 0F | 00 | 00 |

Read it two boxes at a time. `01 48` means LOAD 48 into A. `03 0F` means STORE A into box 0F, which is box 15, the screen. Then `01 69` loads 69, and `03 0F` stores it. At the end `00 00` is HALT.

Before you run it, predict. What will the screen show? Use the ASCII facts from Step 1: 0x48 is 72, and 0x69 is 105.

Now run it. Press **Next instruction** a few times and read the sentence under the screen each time. Press **Step** to see fetch, decode and execute one at a time. Then try the other two programs. Change the numbers in the cells and see what breaks. This is the best way to learn.

```sim
cpu
```

Things to try:

- Change `48` in box 1 to another letter code. `4F` is O, and `4B` is K.
- In the second program, find the instruction `02 30`. It adds 0x30 to A. Why? A holds the number 5, but the screen needs the *character* '5', and the code of the character '5' is 0x35. The code of '0' is 0x30, so number plus 0x30 gives the code of that digit. This is the trap from Step 1.
- In the third program, the JUMP sends the CPU back to box 0, so it prints Z forever. A loop is only a jump backward.
- After the first program has finished, reset it and type `07` into box 8. The CPU fetches it as an instruction. It does not know 07, so it stops. The CPU cannot tell code from data. It obeys whatever the PC points at.

## Step 5. The screen is just memory

In the toy, box 15 is the screen. Is that realistic? Yes. Real computers do the same thing. It is called **memory-mapped I/O**. Some addresses are not memory at all. They are wires to a device, and writing a number to such an address talks to the device.

Here is a real one. A PC that starts in the old BIOS way begins in text mode: 80 columns and 25 rows of characters. That text screen is memory that starts at address `0xB8000`. Each character on the screen uses two boxes: the character code, then a colour. If a program writes 0x48 to address 0xB8000, an H appears in the top-left corner of the screen.

You will write to this exact address in Part 3, and again in your own tiny OS. The keyboard, the disk and the network card work the same way: the CPU reaches each device through special addresses, and the program talks to it by reading and writing numbers.

## Step 6. Programs are numbers too

Look at the toy program again. `01 48 03 0F` is a program. But it is also four numbers in memory, exactly like any data. The CPU cannot tell the difference. It treats whatever the PC points at as an instruction.

Humans prefer names to numbers, so the same program can be written like this:

```text
LOAD  48     put 48 into A
STORE 0F     copy A into box 15, the screen
```

This readable form is called **assembly language**. A program called an **assembler** turns the names into numbers. A real example: on a PC, the instruction "put the value 0x48 into the register named AL" is written `mov al, 0x48`, and the assembler turns it into two bytes, `B0 48`. It is the same idea as our `01 48`.

Almost nobody writes assembly all day. People write in languages like C, and a **compiler** turns that into the numbers. Linux is written mostly in C, with a little assembly in the places that talk straight to the CPU.

One consequence matters a lot in Part 2. Because a program and its data are the same kind of thing, a buggy or evil program can overwrite another program's numbers. Somebody has to guard the boxes. That somebody is the operating system.

## Step 7. Your real computer compared with the toy

| | Toy computer | Your real computer |
|---|---|---|
| Memory | 16 boxes | billions (16 GiB is 17,179,869,184 boxes) |
| Instructions | 6 | hundreds, with many variations |
| Speed | one, when you press a button | billions per second |
| Workers | 1 | several cores, each running this loop |
| Register size | 8 bits | 64 bits |
| Screen | box 15 | a graphics card with its own memory |

The loop is the same: fetch, decode, execute.

One last question. When the power is off, where do programs wait? In **storage**: an SSD or a hard disk. Storage keeps its data without power, but it is much slower than RAM. One access takes roughly 80 to 100 nanoseconds (billionths of a second) for RAM, about 100,000 for an SSD, and 5 to 10 million for a spinning disk. If a RAM access took one minute, an SSD access would take about 17 hours, and a hard disk access would take one to two months.

Because of that gap, the system keeps recently used file data in RAM. That stored copy is called a **cache**. You will see it on a live system in Part 7.

Now look at the real thing. Click each part, then press **Run a program** and follow one program from the disk to the CPU. Compare it with the toy: same loop, but now with real chips.

```viz3d
computer
```

### A note on sizes

1 KiB is 1024 bytes. 1 MiB is 1,048,576 bytes. 1 GiB is 1,073,741,824 bytes. Disk makers use decimal units: 1 GB is 1,000,000,000 bytes. Linux tools report in powers of 1024. That is why a disk sold as 500 GB shows up as roughly 465G. Nothing is missing. The units differ.

## Mistakes people make

- Mixing up memory and storage. "Memory" means RAM. "Storage" means the disk. A file is "in memory" only after it has been loaded into RAM.
- Thinking the CPU understands C or Python. It understands only its own numbers. Other languages are translated into those numbers first.
- Mixing up an address and its content. The address names the box. The content is what is inside.
- Mixing up the number 5 and the character '5'.

## Checkpoint

Try each one before opening the answers.

1. Convert `00101101` to decimal.
2. Convert `0x2F` to decimal.
3. In the toy computer, memory holds `01 05 02 04 02 30 03 0F 00 00` starting at box 0. Predict what appears on the screen.
4. Box 0 holds `04 00`. What does the CPU do?
5. Why is it risky that programs and data are both just numbers in memory?
6. A disk is sold as 1 TB (decimal). Roughly how many GiB will Linux show?

<details>
<summary>Answers</summary>

1. 32 + 8 + 4 + 1 = 45.
2. 2 × 16 + 15 = 47.
3. LOAD 5, then ADD 4 makes 9, then ADD 0x30 makes 0x39, which is the character '9'. The screen shows `9`.
4. JUMP to box 0, which holds the same JUMP. It loops forever on that single instruction.
5. A program can overwrite the instructions or data of another program, and the CPU would obey the damaged numbers without noticing. Something must protect memory. That is the job of the operating system.
6. 1,000,000,000,000 divided by 1,073,741,824 is about 931, so roughly 931 GiB.

</details>

## What comes next

Your toy computer runs one program and trusts it completely. Real computers run hundreds of programs at once, and they cannot trust any of them. Part 2 shows what has to be added to make that safe: the operating system.
