"""Mirror the DA programmer's live text to the BAT session log."""
import os
import re
import runpy
import sys


class LoggedOutput:
    def __init__(self, console, log):
        self.console = console
        self.log = log

    def write(self, text):
        self.log.write(re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]', '', text))
        return self.console.write(text)

    def flush(self):
        self.log.flush()
        self.console.flush()

    def __getattr__(self, name):
        return getattr(self.console, name)


def main():
    sys.argv.pop(0)
    path = os.environ.get("INKTAG_FLASH_LOG")
    if not path:
        runpy.run_path(sys.argv[0], run_name="__main__")
        return
    console = sys.stdout
    with open(path, "a", encoding="utf-8", buffering=1) as log:
        sys.stdout = LoggedOutput(console, log)
        try:
            runpy.run_path(sys.argv[0], run_name="__main__")
        finally:
            sys.stdout = console


if __name__ == "__main__":
    main()
