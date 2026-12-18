"""Single boundary for Yahoo market data. Preserve caller adjustment options."""
import yfinance


def download(*args, **options):
    return yfinance.download(*args, **options)
