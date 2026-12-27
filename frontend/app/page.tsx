"use client";

import { FormEvent, useRef, useState, useSyncExternalStore } from "react";

const STORAGE_KEY = "my-book-library";

const SHELVES = {
  reading: { label: "Currently reading", icon: "📖", badge: "bg-sky-100 text-sky-900" },
  planned: { label: "Plan to read", icon: "🔖", badge: "bg-violet-100 text-violet-900" },
  completed: { label: "Completed", icon: "🏆", badge: "bg-emerald-100 text-emerald-900" },
};

type Shelf = keyof typeof SHELVES;

type Book = {
  id: number;
  title: string;
  author: string;
  status: Shelf;
};

const SHELF_KEYS = Object.keys(SHELVES) as Shelf[];

// Each book gets one of these cover colors.
const COVERS = [
  "from-rose-500 to-orange-400",
  "from-indigo-500 to-sky-400",
  "from-emerald-500 to-lime-400",
  "from-fuchsia-500 to-violet-500",
  "from-amber-500 to-yellow-400",
];

const CONFETTI = ["🎉", "⭐", "📚", "✨", "🎊"];

// Books are saved in this browser, so they stay after a page refresh.
const listeners = new Set<() => void>();
const NO_BOOKS: Book[] = [];
let cachedText: string | null = null;
let cachedBooks: Book[] = NO_BOOKS;

function readBooks() {
  const text = localStorage.getItem(STORAGE_KEY);
  if (text !== cachedText) {
    cachedText = text;
    try {
      const saved = JSON.parse(text ?? "[]");
      cachedBooks = Array.isArray(saved) ? saved : NO_BOOKS;
    } catch {
      cachedBooks = NO_BOOKS;
    }
  }
  return cachedBooks;
}

function saveBooks(books: Book[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function createBook(title: string, author: string, status: Shelf): Book {
  return { id: Date.now(), title, author, status };
}

// Opens a pop-up as soon as it appears on the page.
function openDialog(dialog: HTMLDialogElement | null) {
  if (dialog && !dialog.open) dialog.showModal();
}

function closeDialog(element: HTMLElement) {
  element.closest("dialog")?.close();
}

const fieldStyle =
  "mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 font-normal focus:border-orange-500 focus:outline-2 focus:outline-orange-300";
const buttonStyle =
  "cursor-pointer rounded-full px-5 py-2 font-semibold transition hover:-translate-y-0.5 hover:shadow-md active:scale-95";
const primaryButton = `${buttonStyle} bg-linear-to-r from-orange-500 to-rose-500 text-white`;
const plainButton = `${buttonStyle} border border-stone-300 bg-white text-stone-700`;
const dialogStyle =
  "pop m-auto w-[min(92vw,26rem)] rounded-3xl bg-white p-6 text-stone-800 shadow-2xl backdrop:bg-stone-900/60 backdrop:backdrop-blur-sm";

const ANIMATIONS = `
  @keyframes pop { from { opacity: 0; transform: scale(.85) translateY(12px); } }
  @keyframes slide-up { from { opacity: 0; transform: translateY(16px); } }
  @keyframes float { 50% { transform: translateY(-10px) rotate(6deg); } }
  @keyframes fall { to { transform: translateY(110vh) rotate(540deg); } }
  .pop { animation: pop .25s ease-out; }
  .slide-up { animation: slide-up .35s ease-out backwards; }
  .float { animation: float 3s ease-in-out infinite; }
  .fall { animation: fall 2.6s ease-in forwards; }
  @media (prefers-reduced-motion: reduce) {
    .pop, .slide-up, .float { animation: none; }
    .fall { display: none; }
  }
`;

export default function Home() {
  // The server has no saved books, so it renders an empty library first.
  const books = useSyncExternalStore(subscribe, readBooks, () => NO_BOOKS);
  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [status, setStatus] = useState<Shelf>("reading");
  const [error, setError] = useState("");
  const [bookToRemove, setBookToRemove] = useState<Book | null>(null);
  const [finishedBook, setFinishedBook] = useState<Book | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<number | undefined>(undefined);
  const [filter, setFilter] = useState<Shelf | "all">("all");
  const [query, setQuery] = useState("");

  function showToast(text: string) {
    window.clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = window.setTimeout(() => setToast(""), 3000);
  }

  function openAddBook(shelf: Shelf) {
    setTitle("");
    setAuthor("");
    setStatus(shelf);
    setError("");
    setIsAdding(true);
  }

  function addBook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const newTitle = title.trim();
    const newAuthor = author.trim();

    if (!newTitle) {
      setError("Please enter a book name.");
      return;
    }
    const duplicate = books.some(
      (book) =>
        book.title.toLowerCase() === newTitle.toLowerCase() &&
        book.author.toLowerCase() === newAuthor.toLowerCase(),
    );
    if (duplicate) {
      setError(`"${newTitle}" is already in your library.`);
      return;
    }

    const book = createBook(newTitle, newAuthor, status);
    saveBooks([...books, book]);
    closeDialog(event.currentTarget);
    showToast(`${SHELVES[status].icon} "${newTitle}" added to ${SHELVES[status].label}`);
    if (status === "completed") setFinishedBook(book);
  }

  function moveBook(book: Book, shelf: Shelf) {
    saveBooks(
      books.map((other) => (other.id === book.id ? { ...other, status: shelf } : other)),
    );
    if (shelf === "completed") setFinishedBook(book);
    else showToast(`${SHELVES[shelf].icon} "${book.title}" moved to ${SHELVES[shelf].label}`);
  }

  function removeBook(book: Book) {
    saveBooks(books.filter((other) => other.id !== book.id));
    showToast(`🗑️ "${book.title}" removed`);
  }

  const countOn = (shelf: Shelf) => books.filter((book) => book.status === shelf).length;
  const completed = countOn("completed");
  const progress = books.length ? Math.round((completed / books.length) * 100) : 0;
  const search = query.trim().toLowerCase();
  const visibleShelves = filter === "all" ? SHELF_KEYS : [filter];

  return (
    <div className="flex-1 bg-linear-to-b from-orange-50 to-rose-50 text-stone-800">
      <style>{ANIMATIONS}</style>

      <header className="bg-linear-to-br from-indigo-950 via-purple-900 to-rose-800 px-4 py-12 text-center text-white">
        <div aria-hidden className="mb-3 flex justify-center gap-6 text-4xl">
          {["📕", "📗", "📘"].map((icon, index) => (
            <span key={icon} className="float" style={{ animationDelay: `${index * 0.4}s` }}>
              {icon}
            </span>
          ))}
        </div>
        <h1 className="text-4xl font-bold">Welcome to My Book Library</h1>
        <p className="mt-2 text-rose-100">
          Keep track of what you have read, what you are reading, and what comes next.
        </p>
        <button type="button" onClick={() => openAddBook("reading")} className={`${primaryButton} mt-6`}>
          ＋ Add a book
        </button>
      </header>

      <main className="mx-auto w-full max-w-4xl space-y-5 px-4 py-8">
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="mb-2 flex justify-between font-semibold">
            <span>Your reading progress</span>
            <span>
              {completed} of {books.length} finished
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Books finished"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-3 overflow-hidden rounded-full bg-stone-200"
          >
            <div
              className="h-full rounded-full bg-linear-to-r from-emerald-400 to-teal-500 transition-all duration-700"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <nav aria-label="Show books" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(["all", ...SHELF_KEYS] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`cursor-pointer rounded-2xl p-4 text-left shadow-sm transition hover:-translate-y-1 hover:shadow-md ${
                filter === key ? "bg-indigo-950 text-white" : "bg-white"
              }`}
            >
              <span className="block text-2xl">{key === "all" ? "📚" : SHELVES[key].icon}</span>
              <span className="block text-3xl font-bold">
                {key === "all" ? books.length : countOn(key)}
              </span>
              <span className="text-sm">{key === "all" ? "All books" : SHELVES[key].label}</span>
            </button>
          ))}
        </nav>

        <input
          type="search"
          aria-label="Search books"
          className={fieldStyle}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="🔍 Search by book name or author"
        />

        {visibleShelves.map((shelf) => {
          const matches = books.filter(
            (book) =>
              book.status === shelf &&
              `${book.title} ${book.author}`.toLowerCase().includes(search),
          );
          return (
            <section key={shelf} className="rounded-2xl bg-white p-5 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
                {SHELVES[shelf].icon} {SHELVES[shelf].label}
                <span className={`rounded-full px-2 text-sm ${SHELVES[shelf].badge}`}>
                  {countOn(shelf)}
                </span>
              </h2>
              {matches.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-stone-200 p-6 text-center text-stone-500">
                  {search ? (
                    "No matching books."
                  ) : (
                    <>
                      <p>This shelf is waiting for its first book.</p>
                      <button type="button" onClick={() => openAddBook(shelf)} className={`${plainButton} mt-3`}>
                        ＋ Add one here
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <ul className="grid gap-4 sm:grid-cols-2">
                  {matches.map((book) => (
                    <li
                      key={book.id}
                      className="slide-up flex gap-4 rounded-xl border border-stone-200 p-3 transition hover:-translate-y-1 hover:shadow-lg"
                    >
                      <div
                        aria-hidden
                        className={`flex h-28 w-20 shrink-0 items-center justify-center rounded-r-lg border-l-4 border-black/20 bg-linear-to-br text-3xl font-bold text-white shadow ${COVERS[book.id % COVERS.length]}`}
                      >
                        {Array.from(book.title)[0]?.toUpperCase()}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                        <div className="wrap-break-word">
                          <strong className="block">{book.title}</strong>
                          {book.author && <small className="text-stone-500">by {book.author}</small>}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Shelf for ${book.title}`}
                            className="min-w-44 flex-1 rounded-lg border border-stone-300 bg-white px-2 py-1 text-sm"
                            value={book.status}
                            onChange={(event) => moveBook(book, event.target.value as Shelf)}
                          >
                            {SHELF_KEYS.map((key) => (
                              <option key={key} value={key}>
                                {SHELVES[key].label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            aria-label={`Remove ${book.title}`}
                            onClick={() => setBookToRemove(book)}
                            className="cursor-pointer rounded-lg px-2 py-1 transition hover:scale-125"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </main>

      {isAdding && (
        <dialog ref={openDialog} onClose={() => setIsAdding(false)} aria-labelledby="add-heading" className={dialogStyle}>
          <form onSubmit={addBook} className="space-y-4">
            <h2 id="add-heading" className="text-2xl font-bold">
              📚 Add a new book
            </h2>
            <label className="block text-sm font-semibold">
              Book name
              <input
                className={fieldStyle}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Enter the book name"
                autoFocus
                required
              />
            </label>
            <label className="block text-sm font-semibold">
              Author (optional)
              <input
                className={fieldStyle}
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
                placeholder="Enter the author"
              />
            </label>
            <label className="block text-sm font-semibold">
              Shelf
              <select
                className={fieldStyle}
                value={status}
                onChange={(event) => setStatus(event.target.value as Shelf)}
              >
                {SHELF_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {SHELVES[key].label}
                  </option>
                ))}
              </select>
            </label>
            <p role="alert" className="min-h-5 text-sm text-red-700">
              {error}
            </p>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={(event) => closeDialog(event.currentTarget)} className={plainButton}>
                Cancel
              </button>
              <button type="submit" className={primaryButton}>
                Add book
              </button>
            </div>
          </form>
        </dialog>
      )}

      {bookToRemove && (
        <dialog ref={openDialog} onClose={() => setBookToRemove(null)} aria-labelledby="remove-heading" className={dialogStyle}>
          <h2 id="remove-heading" className="text-xl font-bold">
            Remove this book?
          </h2>
          <p className="my-4 wrap-break-word">
            &quot;{bookToRemove.title}&quot; will be removed from your library.
          </p>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={(event) => closeDialog(event.currentTarget)} className={plainButton}>
              Keep it
            </button>
            <button
              type="button"
              onClick={(event) => {
                removeBook(bookToRemove);
                closeDialog(event.currentTarget);
              }}
              className={`${buttonStyle} bg-red-600 text-white`}
            >
              Remove
            </button>
          </div>
        </dialog>
      )}

      {finishedBook && (
        <dialog ref={openDialog} onClose={() => setFinishedBook(null)} aria-labelledby="done-heading" className={`${dialogStyle} text-center`}>
          <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
            {Array.from({ length: 30 }, (_, index) => (
              <span
                key={index}
                className="fall absolute -top-10 text-2xl"
                style={{ left: `${(index * 37) % 100}%`, animationDelay: `${(index % 10) * 0.15}s` }}
              >
                {CONFETTI[index % CONFETTI.length]}
              </span>
            ))}
          </div>
          <p className="text-6xl">🏆</p>
          <h2 id="done-heading" className="mt-2 text-2xl font-bold">
            Congratulations!
          </h2>
          <p className="my-4 wrap-break-word">You finished &quot;{finishedBook.title}&quot;.</p>
          <button type="button" autoFocus onClick={(event) => closeDialog(event.currentTarget)} className={primaryButton}>
            Awesome!
          </button>
        </dialog>
      )}

      <div role="status" className="fixed inset-x-0 bottom-6 flex justify-center px-4">
        {toast && (
          <p key={toast} className="slide-up rounded-full bg-stone-900 px-5 py-3 text-white shadow-xl">
            {toast}
          </p>
        )}
      </div>
    </div>
  );
}
