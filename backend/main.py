"""Backend for My Book Library: FastAPI with a SQLite database."""

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, StringConstraints

# The database is a single file next to this script.
DATABASE = Path(__file__).with_name("books.db")

Shelf = Literal["reading", "planned", "completed"]


class NewBook(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    author: Annotated[str, StringConstraints(strip_whitespace=True)] = ""
    status: Shelf


class ShelfChange(BaseModel):
    status: Shelf


class Book(NewBook):
    id: int


@contextmanager
def database():
    """Open the database, save the changes, and always close it."""
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    try:
        with connection:
            yield connection
    finally:
        connection.close()


with database() as db:
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS books (
            id     INTEGER PRIMARY KEY AUTOINCREMENT,
            title  TEXT NOT NULL COLLATE NOCASE,
            author TEXT NOT NULL COLLATE NOCASE,
            status TEXT NOT NULL,
            UNIQUE (title, author)
        )
        """
    )

app = FastAPI(title="My Book Library")

# Lets the front end call this server. FRONTEND_URL is set on Render.
allowed_origins = ["http://localhost:3000", "http://127.0.0.1:3000"]
if os.getenv("FRONTEND_URL"):
    allowed_origins.append(os.environ["FRONTEND_URL"].strip().rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)


@app.get("/books")
def list_books() -> list[Book]:
    with database() as db:
        rows = db.execute("SELECT * FROM books ORDER BY id").fetchall()
    return [Book(**row) for row in rows]


@app.post("/books", status_code=201)
def add_book(book: NewBook) -> Book:
    try:
        with database() as db:
            cursor = db.execute(
                "INSERT INTO books (title, author, status) VALUES (?, ?, ?)",
                (book.title, book.author, book.status),
            )
    except sqlite3.IntegrityError:
        raise HTTPException(409, f'"{book.title}" is already in your library.')
    return Book(id=cursor.lastrowid, **book.model_dump())


@app.patch("/books/{book_id}")
def move_book(book_id: int, change: ShelfChange) -> Book:
    with database() as db:
        db.execute("UPDATE books SET status = ? WHERE id = ?", (change.status, book_id))
        row = db.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "That book is no longer in your library.")
    return Book(**row)


@app.delete("/books/{book_id}", status_code=204)
def remove_book(book_id: int) -> None:
    with database() as db:
        db.execute("DELETE FROM books WHERE id = ?", (book_id,))
