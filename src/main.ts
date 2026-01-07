import "./style.css";

/** Generic debounce that preserves `this` + args */
function debounce<T extends (this: any, ...args: any[]) => any>(
  fn: T,
  delay = 300
) {
  let timerId: number | undefined;

  return function (this: ThisParameterType<T>, ...args: Parameters<T>) {
    const context = this;
    window.clearTimeout(timerId);
    timerId = window.setTimeout(() => fn.apply(context, args), delay);
  } as unknown as T;
}

/** Mock API (simulates latency + filtering) */
type Product = { id: string; name: string; category: string; price: number };

const PRODUCTS: Product[] = [
  { id: "p1", name: "AirPods Pro", category: "Audio", price: 249 },
  { id: "p2", name: "MacBook Air", category: "Laptop", price: 999 },
  { id: "p3", name: "Pro Display XDR", category: "Display", price: 4999 },
  {
    id: "p4",
    name: "Mechanical Keyboard",
    category: "Accessories",
    price: 129,
  },
  { id: "p5", name: "Webcam 4K", category: "Accessories", price: 89 },
  { id: "p6", name: "Camera Tripod", category: "Photography", price: 59 },
  { id: "p7", name: "Portable SSD 1TB", category: "Storage", price: 109 },
  { id: "p8", name: "USB-C Hub", category: "Accessories", price: 39 },
  {
    id: "p9",
    name: "Noise Canceling Headphones",
    category: "Audio",
    price: 199,
  },
  { id: "p10", name: "Wireless Mouse", category: "Accessories", price: 49 },
];

function mockSearchApi(query: string): Promise<Product[]> {
  const q = query.trim().toLowerCase();
  const latency = 250 + Math.floor(Math.random() * 250); // 250–500ms

  return new Promise((resolve) => {
    window.setTimeout(() => {
      if (!q) return resolve([]);
      const results = PRODUCTS.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      ).slice(0, 6);
      resolve(results);
    }, latency);
  });
}

class AutocompleteSearch {
  private input: HTMLInputElement;
  private list: HTMLUListElement;
  private statusEl: HTMLElement;
  private countEl: HTMLElement;

  private activeIndex = -1;
  private lastQuery = "";
  private requestId = 0;

  // debounced method (needs correct `this`)
  private debouncedHandleInput: (value: string) => void;

  constructor() {
    this.input = document.querySelector("#q") as HTMLInputElement;
    this.list = document.querySelector("#list") as HTMLUListElement;
    this.statusEl = document.querySelector("#status") as HTMLElement;
    this.countEl = document.querySelector("#count") as HTMLElement;

    // ✅ Key part: debounce returns a function; we bind it so `this` inside debounce = class instance
    this.debouncedHandleInput = debounce(this.handleInput, 450).bind(this);

    this.input.addEventListener("input", (e) => {
      const value = (e.target as HTMLInputElement).value;
      this.debouncedHandleInput(value);
    });

    this.input.addEventListener("keydown", this.handleKeyDown.bind(this));

    // Optional: quick focus (nice for demo)
    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        this.input.focus();
      }
    });

    this.render([]);
    this.setStatus("Idle", false);
  }

  /** This method uses `this` a lot (DOM refs + state). If `this` breaks, the UI breaks. */
  private async handleInput(value: string) {
    const query = value.trim();
    this.lastQuery = query;

    // increment requestId so we can ignore stale responses
    const myId = ++this.requestId;

    if (!query) {
      this.activeIndex = -1;
      this.setStatus("Idle", false);
      this.render([]);
      return;
    }

    this.setStatus("Searching…", true);

    const results = await mockSearchApi(query);

    // ignore stale results (e.g., slow response for older query)
    if (myId !== this.requestId) return;

    this.activeIndex = results.length ? 0 : -1;
    this.setStatus("Done", false);
    this.render(results);
  }

  private handleKeyDown(e: KeyboardEvent) {
    const items = Array.from(
      this.list.querySelectorAll<HTMLLIElement>(".item")
    );
    if (!items.length) {
      if (e.key === "Escape") this.clear();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      this.activeIndex = Math.min(this.activeIndex + 1, items.length - 1);
      this.updateActive(items);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      this.activeIndex = Math.max(this.activeIndex - 1, 0);
      this.updateActive(items);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const active = items[this.activeIndex];
      if (active) active.click();
    } else if (e.key === "Escape") {
      e.preventDefault();
      this.clear();
    }
  }

  private updateActive(items: HTMLLIElement[]) {
    items.forEach((el, idx) =>
      el.classList.toggle("active", idx === this.activeIndex)
    );
    const active = items[this.activeIndex];
    active?.scrollIntoView({ block: "nearest" });
  }

  private clear() {
    this.input.value = "";
    this.lastQuery = "";
    this.activeIndex = -1;
    this.setStatus("Idle", false);
    this.render([]);
  }

  private render(products: Product[]) {
    this.list.innerHTML = "";

    this.countEl.textContent = `${products.length} results`;

    if (!products.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = this.lastQuery
        ? "No matches. Try another keyword."
        : "Start typing to see suggestions…";
      this.list.appendChild(li);
      return;
    }

    for (const [idx, p] of products.entries()) {
      const li = document.createElement("li");
      li.className = "item" + (idx === this.activeIndex ? " active" : "");
      li.setAttribute("role", "option");

      li.innerHTML = `
        <div class="title">
          <div class="name">${highlight(p.name, this.lastQuery)}</div>
          <div class="sub">${p.category}</div>
        </div>
        <div class="price">$${p.price}</div>
      `;

      li.addEventListener("click", () => {
        this.input.value = p.name;
        this.setStatus(`Selected: ${p.name}`, false);
        this.render([]);
      });

      this.list.appendChild(li);
    }
  }

  private setStatus(text: string, loading: boolean) {
    this.statusEl.textContent = text;
    this.statusEl.classList.toggle("loading", loading);
  }
}

function highlight(text: string, query: string) {
  const q = query.trim();
  if (!q) return escapeHtml(text);

  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return escapeHtml(text);

  const before = escapeHtml(text.slice(0, idx));
  const match = escapeHtml(text.slice(idx, idx + q.length));
  const after = escapeHtml(text.slice(idx + q.length));

  return `${before}<mark>${match}</mark>${after}`;
}

function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[
        c
      ]!)
  );
}

new AutocompleteSearch();
