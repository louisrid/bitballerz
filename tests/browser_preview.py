"""Run the integrated HTTP preview against the same browser flow as browser.py."""
from pathlib import Path
from runpy import run_path

run_path(str(Path(__file__).with_name('browser.py')), run_name='__main__')
