---
title: "Who may do what: users, groups and permissions"
date: 2026-11-24
category: "Linux Course"
tags: ["linux", "course", "security", "permissions"]
excerpt: "How the kernel decides who may read, write or run a file. You build a shared folder, break it on purpose, and then decode permissions in code."
series: "Linux from zero to your own tiny OS"
part: 6
draft: false
---
Linux was built for many people to share one machine. Every file and every program belongs to someone, and the kernel checks who is asking on every single access. This part shows you how that check works, and then you will build a shared folder for two users and watch it fail in a very ordinary way.

## The problem

Remember Part 2. Programs run in user mode and must ask the kernel for everything. Remember Part 4. Every file has an inode, and the inode stores an owner and a set of permission bits. Now put them together. When a program calls `open`, the kernel must decide: yes or no? The kernel needs two facts: **who** is asking, and **what the inode allows**.

## Users and groups

Every account has a number, the **UID** (user ID). Every group has a number, the **GID**. Names are only for people. The kernel works with numbers.

```text
$ id
uid=1001(alice) gid=1002(alice) groups=1002(alice)
```

On many Ubuntu systems your groups also include `sudo`, which allows administrator commands. UID **0** is **root**. Root skips almost every permission check. Normal users start at 1000 or 1001 on most systems. Lower numbers belong to system services.

Accounts are kept in plain text files. Look at one line:

```text
$ grep '^alice' /etc/passwd
alice:x:1001:1002::/home/alice:/bin/bash
```

The fields, separated by colons: the name, a placeholder for the password (`x`), the UID, the primary GID, a comment (empty here), the home folder, the login shell. The real password hash is not in this file. It is in `/etc/shadow`, which most users may not read:

```text
$ ls -l /etc/shadow
-rw-r----- 1 root shadow 1380 Dec  1 04:10 /etc/shadow
$ cat /etc/shadow
cat: /etc/shadow: Permission denied
```

Read the first column: owner can read and write, the group `shadow` can read, others get nothing. That is why `cat` was refused. Groups are listed in `/etc/group`.

## Reading permissions

You have seen strings like this since Part 4:

```text
-rwxr-xr--  1 alice devs  220 Nov 24 10:05 deploy.sh
```

The first character is the type: `-` file, `d` folder, `l` symbolic link. The next nine characters are three groups of three, for three kinds of people: the **owner**, the **group**, and **others** (everyone else). In each group, `r` means read, `w` means write, `x` means execute (run), and `-` means "not allowed".

So `rwxr-xr--` says: the owner can read, write and run. The group can read and run. Everybody else can only read.

### The numbers

Remember Part 1: three bits make one octal digit. Each of `r`, `w`, `x` is one bit. Read is worth 4, write is 2, execute is 1. Add what you want:

| Symbols | Sum | Digit |
|---|---|---|
| `rwx` | 4 + 2 + 1 | 7 |
| `r-x` | 4 + 0 + 1 | 5 |
| `r--` | 4 + 0 + 0 | 4 |

So `rwxr-xr--` is **754**. It is stored as nine bits in the inode, exactly as you saw `Access: (0644/-rw-r--r--)` in `stat`. Now click the switches. Each one is one bit. Watch the letters and the number change together. Use the presets to see why `644` and `755` are everywhere.

```viz3d
permissions
```

### What the bits mean on a folder

On a file, `x` means "you may run it as a program". On a **folder** the three bits mean something else:

- `r`: you may list the names inside.
- `w`: you may create, delete and rename names inside (you also need `x`).
- `x`: you may enter the folder and reach things inside it **by name**.

Try it, because it surprises everyone. Do this as a normal user:

```text
$ mkdir demo
$ echo hi > demo/f.txt
$ chmod -r demo
$ ls demo
ls: cannot open directory 'demo': Permission denied
$ cat demo/f.txt
hi
$ chmod +r demo
$ chmod -x demo
$ ls demo
f.txt
$ cat demo/f.txt
cat: demo/f.txt: Permission denied
$ ls -l demo
ls: cannot access 'demo/f.txt': Permission denied
total 0
-????????? ? ? ? ?            ? f.txt
$ chmod 755 demo
```

Without `r` you cannot list the names, but you can still reach a file if you know its name. Without `x` you can list the names, but you cannot reach anything: even `ls -l` fails, because reading an inode means going **through** the folder. The row of question marks is the kernel saying "I know the name, but you may not look at the inode".

## Changing permissions and owners

```text
$ chmod 755 deploy.sh              numeric: rwxr-xr-x
$ chmod u+x deploy.sh              add execute for the owner
$ chmod g-w,o-r file.txt           remove write from the group, read from others
$ chmod a=r file.txt               everybody: read only
$ sudo chown bob file.txt          change the owner
$ sudo chown bob:devs file.txt     change owner and group together
$ sudo chgrp devs file.txt         change only the group
```

In the symbolic form, `u` is the owner, `g` the group, `o` others and `a` all three. `+` adds, `-` removes, `=` sets exactly. Add `-R` to change a whole folder tree. Only the owner may change permissions. Only root may give a file to another user.

## umask: where the default permissions come from

When a program creates a file, it asks for a starting permission. For ordinary files that is `666` (read and write for everyone), and for folders it is `777`. Then the **umask** removes bits. The usual umask is `022`, which removes write for the group and others.

| | Start | After umask 022 | After umask 002 |
|---|---|---|---|
| New file | 666 | 644 | 664 |
| New folder | 777 | 755 | 775 |

See it yourself:

```text
$ umask
0022
$ touch f1; mkdir d1
$ umask 002
$ touch f2; mkdir d2
$ ls -ld f1 d1 f2 d2
drwxr-xr-x ... d1
drwxrwxr-x ... d2
-rw-r--r-- ... f1
-rw-rw-r-- ... f2
```

A umask set in a terminal lasts only for that shell. To keep it, put `umask 002` in `~/.bashrc`. Remember this number. In the lab below it causes a very real problem.

## Special bits

| Bit | On | Effect |
|---|---|---|
| setuid (`4000`) | a program | It runs as the **owner of the file**, not as the user who started it |
| setgid (`2000`) | a folder | New files inside inherit the folder's group |
| sticky (`1000`) | a folder | Only the owner of a file may delete it, even if the folder is writable by all |

```text
$ ls -ld /tmp
drwxrwxrwt 12 root root 4096 Dec  1 04:20 /tmp
$ ls -l /usr/bin/passwd
-rwsr-xr-x 1 root root 59976 ... /usr/bin/passwd
```

`/tmp` ends with `t`: the sticky bit. Everyone may create files there, and nobody may delete the files of others. `/usr/bin/passwd` shows `s` where the owner's `x` would be: setuid. Any user can run it to change a password, and it runs as root so it can write `/etc/shadow`. That sounds scary, and it is. It is also how `sudo` works, because `sudo` is a setuid-root program.

## Inside: how the kernel decides

When you call `open` on a file, the kernel runs a short algorithm. In the Linux source it is the function `inode_permission()`, which ends up in `generic_permission()` in `fs/namei.c`. The idea, in plain words:

1. If the caller is **root**, allow (with a few exceptions).
2. Else if the caller's UID equals the file's owner, use **only the owner bits**.
3. Else if the caller belongs to the file's group, use **only the group bits**.
4. Else use the **others** bits.

Only **one** class is used, the first that matches. So if the owner has `r--` and the group has `rw-`, the owner still cannot write. The owner's own bits win, even though they are stricter.

The caller's UID, GIDs and powers are stored in the process's `struct cred`, defined in `include/linux/cred.h`. Part 7 shows where that lives.

## Build it 1: decode the bits yourself

`ls -l` does not know a secret. It reads the 9 bits from the inode and turns each into a letter. Write that. Create `modestr.c`:

```c
#include <stdio.h>
#include <sys/stat.h>

int main(int argc, char **argv) {
    struct stat st;
    if (argc < 2 || stat(argv[1], &st) < 0) return 1;

    char s[10] = "---------";
    const char letters[] = "rwx";
    for (int i = 0; i < 9; i++)
        if (st.st_mode & (0400 >> i))        /* 0400 is owner-read; shift right one bit each turn */
            s[i] = letters[i % 3];

    printf("%s  %o\n", s, st.st_mode & 0777);
    return 0;
}
```

`0400` in octal is the single bit for "owner can read". Shifting it right by one gives "owner can write", then "owner can run", then the group's three, then the others' three. For each bit that is set in `st_mode`, we write a letter. Compile and try:

```text
$ gcc -Wall -o modestr modestr.c
$ touch t; chmod 640 t
$ ./modestr t
rw-r-----  640
$ ./modestr /etc/passwd
rw-r--r--  644
$ ./modestr modestr
rwxr-xr-x  755
```

That is the whole trick behind the first column of `ls -l`.

## Build it 2: setuid, seen from inside

Create `whoru.c`:

```c
#include <stdio.h>
#include <unistd.h>

int main(void) {
    printf("real uid: %d, effective uid: %d\n", getuid(), geteuid());
    return 0;
}
```

A process has two UIDs. The **real UID** is who started it. The **effective UID** is the one the kernel checks for permissions. Normally they are the same. Run it, then make it setuid-root:

```text
$ gcc -o whoru whoru.c
$ ./whoru
real uid: 1001, effective uid: 1001
$ sudo chown root:root whoru
$ sudo chmod 4755 whoru
$ ls -l whoru
-rwsr-xr-x 1 root root 16048 Dec  1 04:25 whoru
$ ./whoru
real uid: 1001, effective uid: 0
```

The real UID is still yours. But the effective UID is **0**: the kernel, while running the program (`exec`, Part 7), saw the setuid bit and set the effective UID to the file's owner. In the source this is done in `fs/exec.c`. Delete it right away: `sudo rm whoru`. A setuid-root program that you wrote yourself is a security hole. In a real system, every setuid-root program is carefully audited, and the fewer there are, the better.

## `sudo`

Working as root all the time is dangerous, since one typo can destroy the system. `sudo` runs **one** command as root after you type **your own** password. Who may use it is written in `/etc/sudoers`. Edit that file only with `visudo`, which checks the syntax before saving, because a broken file can lock you out. On Ubuntu, members of the `sudo` group may use it. `sudo -l` lists what you are allowed to run.

## Lab: a shared project folder

The goal: two users, `alice` and `bob`, share the folder `/srv/project`. Anything one creates must be editable by the other. You will hit a real problem on the way. First build it, as an administrator:

```text
$ sudo groupadd devs
$ sudo useradd -m -s /bin/bash bob
$ sudo passwd bob
$ sudo usermod -aG devs alice
$ sudo usermod -aG devs bob
$ sudo mkdir /srv/project
$ sudo chown root:devs /srv/project
$ sudo chmod 2775 /srv/project
$ ls -ld /srv/project
drwxrwsr-x 2 root devs 4096 Dec  1 16:40 /srv/project
```

`-aG` appends a group (without `-a`, it would replace all other groups). `2775` is setgid (2) plus `rwxrwxr-x` (775). The `s` in the group's `x` position is the setgid bit. Group changes apply to new logins, so run `newgrp devs`, or log out and back in. Then check with `id`:

```text
$ id
uid=1001(alice) gid=1002(alice) groups=1002(alice),1004(devs)
```

Now create a file as alice:

```text
$ touch /srv/project/plan.txt
$ ls -l /srv/project
total 0
-rw-r--r-- 1 alice devs 0 Dec  1 16:40 plan.txt
```

The group is `devs`: that is the setgid bit doing its job. Now become bob and try to add a line:

```text
$ su - bob
$ echo "bob was here" >> /srv/project/plan.txt
-bash: /srv/project/plan.txt: Permission denied
```

It fails. Why? Look at the permissions again: `-rw-r--r--`. The group may read but not write. And why is it `644`? The **umask** (022). The folder is right, but the file was created with the default permissions. There are two fixes.

For this one file, as alice: `chmod g+w /srv/project/plan.txt`.

For every future file, set a umask of 002 for both users. Try it:

```text
$ umask 002
$ touch /srv/project/plan2.txt
$ ls -l /srv/project/plan2.txt
-rw-rw-r-- 1 alice devs 0 Dec  1 16:40 /srv/project/plan2.txt
```

Now as bob:

```text
$ echo "bob was here" >> /srv/project/plan2.txt
$ cat /srv/project/plan2.txt
bob was here
```

It works, because the group now has `rw`. To keep the fix, add `umask 002` to the `~/.bashrc` of both users. Finally clean up: `sudo userdel -r bob`.

You just debugged a permission problem the way professionals do: read the mode with `ls -l`, check who you are with `id`, and think about which class applies.

## Mistakes people make

- Using `chmod 777` to "make it work". It removes every protection. Find the real cause with `ls -l` and `id`.
- Forgetting that a new group membership needs a new login.
- Changing a folder's permissions and forgetting the folders above it. To reach `/a/b/c` you need `x` on `/a` and on `/a/b`.
- Forgetting the umask when sharing files.
- Running everything with `sudo` and then wondering why files belong to root.
- Thinking the owner can do whatever the group can do. Only one class applies.

## Checkpoint

1. Decode `-rw-r-----` and give its number.
2. Write a `chmod` command that gives the owner read and write, the group read, and others nothing.
3. A folder has `r--` for you and no `x`. What can you do with it?
4. With umask `027`, what permissions does a new file get?
5. A file is `---rw-rw-` and you are its owner and in its group. Can you write to it? Why?
6. Why is `/tmp` shown as `drwxrwxrwt`?
7. In `whoru`, what is the difference between the real and the effective UID?

<details>
<summary>Answers</summary>

1. A normal file. The owner can read and write, the group can read, others get nothing. The number is 640.
2. `chmod 640 file`, or `chmod u=rw,g=r,o= file`.
3. You can list the names. You cannot open anything inside, and `ls -l` fails.
4. 666 with 027 removed is 640.
5. No. You are the owner, so only the owner bits apply, and they are `---`. The group bits are not used, even though they would allow it.
6. Everyone may create files there. The sticky bit (`t`) stops users from deleting each other's files.
7. The real UID is who started the process. The effective UID is the one the kernel uses for permission checks. A setuid program starts with its effective UID set to the file's owner.

</details>

## What comes next

Permissions apply to **processes** acting for a user. You have met processes many times: `cat`, `mini-cat`, `bash`. Part 7 opens them up: what a process is made of, how a shell starts one, and how to watch it and stop it. You will write a small shell yourself.
