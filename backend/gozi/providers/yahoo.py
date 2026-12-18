"""Single boundary for Yahoo market data. Preserve caller adjustment options."""
import yfinance


def download(*args, **options):
    return yfinance.download(*args, **options)


def daily_rows(symbol):
    """Single unadjusted IDX equity. Preserve missing observations for validation."""
    frame = download(symbol + ".JK", interval="1d", period="1mo", timeout=10,
                     threads=False, progress=False, auto_adjust=False, multi_level_index=False)
    for stamp, row in frame.iterrows():
        yield {"time": stamp, "open": row["Open"], "high": row["High"],
               "low": row["Low"], "close": row["Close"], "volume": row["Volume"]}
