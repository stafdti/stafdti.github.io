# Mindmap App

A standalone web app for building simple mindmaps, managing multiple mindmap projects, and storing everything in your browser's localStorage (no account required). Features export/import as JSON for sharing or backup.

## Features

- Create and manage multiple mindmap projects
- Each project is a separate mindmap
- Drag-and-drop nodes; double-click nodes to edit text
- "New Project" to start a new mindmap, with project switcher sidebar
- Export and import mindmaps as JSON files
- Persistent storage (localStorage), all in your browser
- Keyboard shortcut: **Ctrl+N** to add a new node to the current mindmap

## Usage

1. **Open [mindmap/index.html](index.html) in your browser.**
2. **To start:** Click "New Project" to create a new mindmap.
3. **Switch projects:** Click any project in the sidebar list to switch.
4. **Add nodes:** Press **Ctrl+N** (Cmd+N on Mac) to add a mindmap node, then drag or edit its text.
5. **Move nodes:** Click and drag to reposition any node.
6. **Rename project:** (Remove/re-add with new name for now.)
7. **Export:** Click "Export" to download the current mindmap data as a JSON file.
8. **Import:** Click the file picker (or drop a JSON file) to load a mindmap project as a new project.

## Data Model

All mindmap data is stored as JSON in localStorage, keyed under `mindmapProjects`. Each project contains an array of nodes (id, text, x, y) and placeholder for connections.

## Roadmap / TODO

- Add node/connection linking via UI (currently only nodes)
- Allow renaming and deleting projects
- Visualize connections using lines/SVG
- Undo/redo support
- Zoom and pan the canvas
- Add color styling to nodes

## License

See [../LICENSE](../LICENSE)
