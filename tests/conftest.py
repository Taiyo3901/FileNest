import os
import sys

# native-host のモジュールを import できるようにする
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "native-host"))
