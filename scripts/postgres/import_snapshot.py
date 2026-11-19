"""Import a complete DynamoDB snapshot into a new PostgreSQL store schema.

Install psycopg[binary] and simplejson. Set DATABASE_URL and pass the export
directory as the only argument. An existing store schema is never overwritten.
"""
import os
import sys
from decimal import Decimal
from pathlib import Path

import psycopg
from psycopg import sql
import simplejson as json


def decode(value):
    kind, data = next(iter(value.items()))
    if kind in ("S", "BOOL"):
        return data
    if kind == "N":
        return Decimal(data)
    if kind == "NULL":
        return None
    if kind == "M":
        return {key: decode(item) for key, item in data.items()}
    if kind == "L":
        return [decode(item) for item in data]
    raise ValueError(f"Unsupported DynamoDB type: {kind}")


def import_snapshot(folder):
    with psycopg.connect(os.environ["DATABASE_URL"]) as connection:
        connection.execute(Path(__file__).with_name("schema.sql").read_text())
        tables = connection.execute(
            "SELECT tablename FROM pg_tables WHERE schemaname = 'store' ORDER BY tablename"
        ).fetchall()
        count = 0
        for (name,) in tables:
            source = folder / f"export-{name.replace('_', '-')}.json"
            items = json.loads(source.read_text())["Items"]
            table = sql.Identifier("store", name)
            with connection.cursor() as cursor:
                cursor.executemany(
                    sql.SQL("INSERT INTO {} (document) VALUES (%s::jsonb)").format(table),
                    [(json.dumps(decode({"M": item})),) for item in items],
                )
            total = connection.execute(sql.SQL("SELECT count(*) FROM {}").format(table)).fetchone()[0]
            if total != len(items):
                raise ValueError(f"Row count mismatch in {name}")
            count += total
    print(f"Imported {count} records into {len(tables)} tables.")


if __name__ == "__main__":
    import_snapshot(Path(sys.argv[1]))
