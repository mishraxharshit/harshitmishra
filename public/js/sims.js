// Small interactive simulators for the course. A fenced block  ```sim  then a name  becomes a simulator.
const SIMS = {};
const hex = n => n.toString(16).toUpperCase().padStart(2, '0');
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export function mountSim(node) { const f = SIMS[node.dataset.sim]; if (!f) { node.textContent = 'Unknown simulator: ' + node.dataset.sim; return; } node.className = 'sim'; f(node); }

/* ---------- the toy CPU ---------- */
SIMS.cpu = root => {
  const PROGS = {
    'Print Hi': [1, 0x48, 3, 15, 1, 0x69, 3, 15, 0, 0],
    'Add 2 + 3, print the digit': [1, 2, 2, 3, 2, 0x30, 3, 15, 0, 0],
    'Print Z forever (a loop)': [1, 0x5A, 3, 15, 4, 0],
  };
  let mem, pc, a, op, arg, phase, screen, halted, timer, cur = 'Print Hi';
  root.innerHTML = `<div class="sim-head"><b class="mono">Toy computer</b><label class="mono">Program <select></select></label></div>
    <div class="sim-grid"><div><p class="mono dim">Memory: 16 cells, hex</p><div class="cells"></div></div>
    <div><p class="mono dim">CPU</p><div class="regs"></div><p class="mono dim" style="margin-top:.8rem">Screen (cell 15)</p><div class="screen"></div></div></div>
    <p class="sim-say" aria-live="polite"></p>
    <div class="sim-ctl"><button class="chip" data-a="step">Step</button><button class="chip" data-a="inst">Next instruction</button><button class="chip" data-a="run">Run</button><button class="chip" data-a="reset">Reset</button></div>
    <p class="mono dim sim-key">Instructions: 00 HALT, 01 LOAD A,n, 02 ADD A,n, 03 STORE A into cell n, 04 JUMP to cell n, 05 LOAD A from cell n. Each instruction takes two cells.</p>`;
  const sel = root.querySelector('select'), cells = root.querySelector('.cells'), regs = root.querySelector('.regs'), scr = root.querySelector('.screen'), say = root.querySelector('.sim-say');
  Object.keys(PROGS).forEach(k => sel.append(new Option(k, k)));
  const inputs = [...Array(16)].map((_, i) => { const c = el('div', 'cell', `<small>${i}</small>`), inp = el('input'); inp.maxLength = 2; inp.setAttribute('aria-label', 'cell ' + i);
    inp.oninput = () => { const v = parseInt(inp.value, 16); if (!isNaN(v)) mem[i] = v & 255; }; c.append(inp); cells.append(c); return { c, inp }; });
  const draw = () => { inputs.forEach((x, i) => { x.inp.value = hex(mem[i]); x.c.classList.toggle('pc', !halted && (i === pc || i === pc + 1)); x.c.classList.toggle('scr', i === 15); });
    regs.innerHTML = `<div><span class="mono dim">PC</span> <b>${pc}</b> <span class="dim">(next instruction at cell ${pc})</span></div><div><span class="mono dim">A</span> <b>${hex(a)}</b> <span class="dim">= ${a}${a >= 32 && a < 127 ? ` = '${String.fromCharCode(a)}'` : ''}</span></div>
      <div><span class="mono dim">Instruction</span> <b>${op == null ? '-' : hex(op) + ' ' + hex(arg)}</b></div><div><span class="mono dim">Phase</span> <b>${halted ? 'STOPPED' : ['FETCH next', 'DECODE next', 'EXECUTE next'][phase]}</b></div>`;
    scr.textContent = screen.slice(-28) || ' '; };
  const reset = () => { stop(); mem = new Array(16).fill(0); PROGS[cur].forEach((v, i) => mem[i] = v); pc = 0; a = 0; op = arg = null; phase = 0; screen = ''; halted = false;
    say.textContent = 'Press Step. The CPU repeats three things forever: fetch, decode, execute.'; draw(); };
  const what = () => ({ 0: 'HALT. Stop.', 1: `LOAD. Put the number ${hex(arg)} into A.`, 2: `ADD. Add ${hex(arg)} to A.`, 3: `STORE. Copy A into cell ${arg}.`, 4: `JUMP. Continue from cell ${arg}.`, 5: `LOAD from memory. Put what is in cell ${arg} into A.` }[op] || `${hex(op)} is not an instruction this CPU knows. It stops.`);
  function step() {
    if (halted) return;
    if (phase === 0) { if (pc > 14) { halted = true; say.textContent = 'FETCH: the program ran off the end of memory. The CPU stops.'; return draw(); } op = mem[pc]; arg = mem[pc + 1]; say.textContent = `FETCH: read cell ${pc} (${hex(op)}) and cell ${pc + 1} (${hex(arg)}). These two numbers are the next instruction.`; phase = 1; }
    else if (phase === 1) { say.textContent = `DECODE: ${hex(op)} means ${what()}`; phase = 2; }
    else { let m = '';
      if (op === 1) { a = arg; pc += 2; m = `A is now ${hex(a)}.`; }
      else if (op === 2) { a = (a + arg) & 255; pc += 2; m = `A is now ${hex(a)}.`; }
      else if (op === 3) { mem[arg & 15] = a; pc += 2; m = `Cell ${arg & 15} now holds ${hex(a)}.`; if ((arg & 15) === 15) { const ch = a >= 32 && a < 127 ? String.fromCharCode(a) : '?'; screen += ch; m += ` Cell 15 is wired to the screen, so the character '${ch}' appears.`; } }
      else if (op === 4) { pc = arg; m = `The next instruction is now read from cell ${pc}.`; }
      else if (op === 5) { a = mem[arg & 15]; pc += 2; m = `A is now ${hex(a)}.`; }
      else { halted = true; m = op === 0 ? 'The CPU has stopped.' : 'Data was treated as an instruction. The CPU cannot tell the difference. It stops.'; }
      say.textContent = 'EXECUTE: ' + m; phase = 0; if (halted) op = op; }
    draw();
  }
  const inst = () => { do step(); while (phase !== 0 && !halted); };
  const stop = () => { clearInterval(timer); timer = null; const r = root.querySelector('[data-a=run]'); if (r) r.textContent = 'Run'; };
  root.querySelector('.sim-ctl').onclick = e => { const k = e.target.dataset.a; if (k === 'step') step(); if (k === 'inst') inst(); if (k === 'reset') reset();
    if (k === 'run') { if (timer) return stop(); e.target.textContent = 'Pause'; timer = setInterval(() => { if (halted) return stop(); inst(); if (screen.length > 40) stop(); }, 650); } };
  sel.onchange = () => { cur = sel.value; reset(); }; reset();
};

/* ---------- the boot sequence ---------- */
SIMS.boot = root => {
  const S = [
    ['Power on', 'Electricity reaches the CPU. The CPU starts at one fixed address built into the chip. That address holds the first instruction of the firmware.', 'Lives in: the CPU and a flash chip on the motherboard'],
    ['Firmware (BIOS or UEFI)', 'The firmware checks that memory and the basic hardware respond. Then it looks for a disk to boot from.', 'Lives in: a flash chip on the motherboard'],
    ['Boot sector', 'On a BIOS machine, the firmware reads the first 512 bytes of the disk into memory at address 0x7C00. It checks that the last two bytes are 0x55 and 0xAA. If they are, it jumps to 0x7C00 and the CPU runs those bytes. UEFI machines load a program file from a small special partition instead. The idea is the same.', 'Lives in: the first 512 bytes of the disk (BIOS), or an .efi file (UEFI)'],
    ['Bootloader (GRUB)', '512 bytes are too small to do much. They load a bigger program, the bootloader. It shows the boot menu, finds the kernel file on disk, copies it into memory and jumps into it.', 'Lives in: /boot/grub/ and the kernel file /boot/vmlinuz-...'],
    ['Kernel starts', 'Linux starts running C code. It sets up memory management, the scheduler and the drivers, and it finds the root filesystem. The C function where this begins is start_kernel().', 'Source: init/main.c in the Linux source tree'],
    ['Root filesystem mounted', 'The kernel attaches your main disk as / (the tree from part 4). A small helper called the initramfs often does this first step.', 'Lives in: / and /boot/initrd.img-...'],
    ['PID 1 starts', 'The kernel starts the first process. On most distributions it is systemd. Every other process is its child, grandchild, and so on.', 'Lives in: /sbin/init, a link to systemd'],
    ['Services and login', 'systemd starts the services in order: logging, networking, ssh. Then a login prompt appears. You type your name and password.', 'Lives in: /etc/systemd/ and /usr/lib/systemd/'],
    ['Your shell', 'After login the system starts your shell, bash. It waits for you to type. From here on, everything you run is a process asking the kernel for help.', 'Lives in: /bin/bash'],
  ];
  let i = 0; root.innerHTML = `<div class="sim-head"><b class="mono">From power button to prompt</b></div><div class="boot"><ol class="boot-list"></ol><div class="boot-card"><p class="mono dim boot-n"></p><h4></h4><p class="boot-d"></p><p class="mono dim boot-w"></p></div></div>
    <div class="sim-ctl"><button class="chip" data-a="prev">Back</button><button class="chip" data-a="next">Next stage</button></div>`;
  const list = root.querySelector('.boot-list'), card = root.querySelector('.boot-card');
  S.forEach((s, k) => { const li = el('li', '', s[0]); li.onclick = () => { i = k; draw(); }; list.append(li); });
  const draw = () => { [...list.children].forEach((li, k) => { li.classList.toggle('on', k === i); li.classList.toggle('done', k < i); }); card.querySelector('.boot-n').textContent = `Stage ${i + 1} of ${S.length}`; card.querySelector('h4').textContent = S[i][0]; card.querySelector('.boot-d').textContent = S[i][1]; card.querySelector('.boot-w').textContent = S[i][2]; };
  root.querySelector('.sim-ctl').onclick = e => { const k = e.target.dataset.a; if (k === 'next') i = Math.min(S.length - 1, i + 1); if (k === 'prev') i = Math.max(0, i - 1); draw(); }; draw();
};

/* ---------- wildcard (glob) playground ---------- */
SIMS.glob = root => {
  const FILES = ['a.txt', 'b.txt', 'c.log', 'data1.csv', 'data10.csv', 'data2.csv', 'notes.md', 'photo.jpg', 'Report.TXT', '.hidden'];
  root.innerHTML = `<div class="sim-head"><b class="mono">What does the shell turn my pattern into?</b></div>
    <p class="mono dim">Files in this folder</p><div class="glob-files"></div>
    <label class="mono dim">Type a pattern. The command is <code>echo PATTERN</code></label>
    <input class="glob-in" value="*.txt" spellcheck="false" autocomplete="off" aria-label="pattern">
    <label class="mono"><input type="checkbox" class="glob-q"> wrap the pattern in "quotes"</label>
    <p class="sim-say" aria-live="polite"></p><div class="glob-out"></div>
    <p class="mono dim sim-key glob-key">Try: *.txt   data?.csv   data[0-9].csv   data*   *   .*   file{1,2,3}.md   *.nothing   Report.txt</p>`;
  const files = root.querySelector('.glob-files'), inp = root.querySelector('.glob-in'), q = root.querySelector('.glob-q'), say = root.querySelector('.sim-say'), out = root.querySelector('.glob-out');
  const spans = FILES.map(f => { const s = el('span', 'gf', f); files.append(s); return s; });
  const run = () => {
    const p = inp.value; let words, why, hits = new Set();
    if (!p) { words = []; why = 'Type something above.'; }
    else if (q.checked) { words = [p]; why = 'Quotes switch the shell expansion off, so echo receives your pattern exactly as typed.'; }
    else if (/\{[^{}]*,[^{}]*\}/.test(p)) { const m = p.match(/^(.*?)\{([^{}]*)\}(.*)$/); words = m[2].split(',').map(x => m[1] + x + m[3]); why = 'Braces generate words. They never look at any files.'; }
    else if (/[*?[]/.test(p)) {
      let re = null; try { re = new RegExp('^' + p.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'); } catch { re = null; }
      words = re ? FILES.filter(f => re.test(f) && (!f.startsWith('.') || p.startsWith('.'))) : [];
      words.forEach(w => hits.add(w));
      if (words.length) why = `The shell replaced the pattern with the ${words.length} name${words.length > 1 ? 's' : ''} that match. The command never sees the star. Names starting with a dot match only a pattern that starts with a dot. Case matters.`;
      else { words = [p]; why = 'Nothing matched, so bash leaves the pattern unchanged and echo prints it. This is why a typo can fail in odd ways.'; }
    } else { words = [p]; why = 'No special characters, so the shell passes the word on unchanged.'; }
    spans.forEach((s, i) => s.classList.toggle('hit', hits.has(FILES[i])));
    say.textContent = why; out.innerHTML = `<p class="mono dim">echo receives ${words.length} word${words.length === 1 ? '' : 's'}</p><div class="glob-files">${words.map(w => `<span class="gf hit">${w.replace(/</g, '&lt;')}</span>`).join('') || '<span class="gf">(nothing)</span>'}</div>`;
  };
  inp.oninput = run; q.onchange = run; run();
};
