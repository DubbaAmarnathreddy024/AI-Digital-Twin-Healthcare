
from getpass import getpass

from sqlalchemy.orm import Session

from database.connection import SessionLocal
from database.models import User
from backend.auth import hash_password


def main():
    db: Session = SessionLocal()

    try:
        print("=== HealthTwin Admin Setup ===")

        username = input("Admin username: ").strip()
        full_name = input("Admin full name: ").strip()
        email = input("Admin email: ").strip().lower()

        password = getpass("Admin password (minimum 12 characters): ")
        confirm = getpass("Confirm password: ")

        if len(username) < 3 or len(full_name) < 2:
            print("Invalid username or full name.")
            return

        if len(password) < 12:
            print("Admin password must be at least 12 characters.")
            return

        if password != confirm:
            print("Passwords do not match.")
            return

        if db.query(User).filter(User.username == username).first():
            print("Username already exists.")
            return

        if db.query(User).filter(User.email == email).first():
            print("Email already exists.")
            return

        admin = User(
            username=username,
            password_hash=hash_password(password),
            role="admin",
            account_status="active",
            full_name=full_name,
            email=email,
        )

        db.add(admin)
        db.commit()

        print("Admin account created successfully.")

    except Exception as error:
        db.rollback()
        print("Admin creation failed:", str(error))

    finally:
        db.close()


if __name__ == "__main__":
    main()
