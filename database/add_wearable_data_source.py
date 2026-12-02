
from sqlalchemy import text
from database.connection import engine


def migrate():
    print("\nStarting wearable data-source migration...")

    try:
        with engine.begin() as connection:
            connection.execute(text("""
                ALTER TABLE wearable_readings
                ADD COLUMN IF NOT EXISTS data_source
                VARCHAR(20) NOT NULL DEFAULT 'legacy';
            """))

            connection.execute(text("""
                UPDATE wearable_readings
                SET data_source = 'legacy'
                WHERE data_source IS NULL;
            """))

            result = connection.execute(text("""
                SELECT data_source, COUNT(*)
                FROM wearable_readings
                GROUP BY data_source
                ORDER BY data_source;
            """))

            print("\nWearable reading source summary:")
            for source, count in result:
                print(f"{source}: {count}")

        print("\nMigration completed successfully!")

    except Exception as error:
        print("\nMigration failed:")
        print(error)
        raise


if __name__ == "__main__":
    migrate()
