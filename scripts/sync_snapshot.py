"""Copy the canonical export into the Flask deployment root without reformatting."""

from pathlib import Path
from shutil import copyfile

root = Path(__file__).resolve().parents[1]
copyfile(
    root / "network/topology.snapshot.json",
    root / "apps/api/data/topology.snapshot.json",
)
