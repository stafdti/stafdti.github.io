(() => {
  "use strict";

  const STORAGE_KEY = "mindmap-studio-data";
  const SIMPLE_VIEW_STORAGE_KEY = "mindmap-studio-simple-view";
  const SCHEMA_VERSION = 2;
  const NODE_WIDTH = 220;
  const NODE_HEIGHT = 118;
  const NODE_GAP_X = 56;
  const NODE_GAP_Y = 28;
  const CONTAINER_PADDING = 0;

  class MindmapStudio {
    constructor() {
      this.state = this.loadState();
      this.selectedNodeId = null;
      this.dragState = null;
      this.history = [JSON.stringify(this.state)];
      this.future = [];
      this.view = { scale: 1, offsetX: 0, offsetY: 0 };
      this.canvasPanState = null;
      this.simpleView = localStorage.getItem(SIMPLE_VIEW_STORAGE_KEY) === "true";

      this.elements = {
        projectList: document.getElementById("projectList"),
        newProjectBtn: document.getElementById("newProjectBtn"),
        exportBtn: document.getElementById("exportBtn"),
        exportAllBtn: document.getElementById("exportAllBtn"),
        importBtn: document.getElementById("importBtn"),
        importInput: document.getElementById("importInput"),
        addRootNodeBtn: document.getElementById("addRootNodeBtn"),
        addChildNodeBtn: document.getElementById("addChildNodeBtn"),
        renameProjectBtn: document.getElementById("renameProjectBtn"),
        deleteProjectBtn: document.getElementById("deleteProjectBtn"),
        fitViewBtn: document.getElementById("fitViewBtn"),
        simpleViewBtn: document.getElementById("simpleViewBtn"),
        resetViewBtn: document.getElementById("resetViewBtn"),
        undoBtn: document.getElementById("undoBtn"),
        redoBtn: document.getElementById("redoBtn"),
        currentProjectName: document.getElementById("currentProjectName"),
        nodeCountBadge: document.getElementById("nodeCountBadge"),
        selectionInfo: document.getElementById("selectionInfo"),
        mindmapContainer: document.getElementById("mindmapContainer"),
        connectionLayer: document.getElementById("connectionLayer"),
        emptyState: document.getElementById("emptyState"),
        nodeTemplate: document.getElementById("nodeTemplate"),
        helpDialog: document.getElementById("helpDialog"),
        helpDialogTitle: document.getElementById("helpDialogTitle"),
        helpDialogBody: document.getElementById("helpDialogBody"),
      };

      this.bindEvents();
      this.render();
    }

    updateSimpleViewButton() {
      this.elements.simpleViewBtn.setAttribute("aria-pressed", String(this.simpleView));
      this.elements.simpleViewBtn.classList.toggle("active", this.simpleView);
    }

    createEmptyState() {
      return {
        version: SCHEMA_VERSION,
        currentProjectId: null,
        projects: [],
      };
    }

    loadState() {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (!stored) {
          return this.createEmptyState();
        }

        const parsed = JSON.parse(stored);
        return this.normalizeState(parsed);
      } catch (error) {
        console.warn("Unable to load saved mindmap data.", error);
        return this.createEmptyState();
      }
    }

    normalizeState(rawState) {
      const source = rawState && typeof rawState === "object" ? rawState : {};
      const rawProjects = Array.isArray(source.projects)
        ? source.projects
        : Array.isArray(source)
          ? source
          : [];

      const projects = rawProjects
        .filter((project) => project && typeof project === "object")
        .map((project) => this.normalizeProject(project));

      const currentProjectId = projects.some((project) => project.id === source.currentProjectId)
        ? source.currentProjectId
        : projects[0]?.id || null;

      return {
        version: SCHEMA_VERSION,
        currentProjectId,
        projects,
      };
    }

    normalizeProject(rawProject) {
      const map = rawProject.mindmap && typeof rawProject.mindmap === "object"
        ? rawProject.mindmap
        : rawProject;

      const nodes = Array.isArray(map.nodes)
        ? map.nodes
            .filter((node) => node && typeof node === "object")
            .map((node) => ({
              id: typeof node.id === "string" ? node.id : this.createId(),
              label: String(node.label ?? node.text ?? "Untitled node").trim() || "Untitled node",
              x: Number.isFinite(Number(node.x)) ? Number(node.x) : 0,
              y: Number.isFinite(Number(node.y)) ? Number(node.y) : 0,
              parentId: typeof node.parentId === "string" ? node.parentId : null,
              createdAt: typeof node.createdAt === "string" ? node.createdAt : new Date().toISOString(),
              color: ["violet", "cyan", "green", "orange", "pink", "blue", "teal", "gold"].includes(node.color) ? node.color : "violet",
            }))
        : [];

      const nodeIds = new Set(nodes.map((node) => node.id));
      nodes.forEach((node) => {
        if (!nodeIds.has(node.parentId) || node.parentId === node.id) {
          node.parentId = null;
        }
      });

      return {
        id: typeof rawProject.id === "string" ? rawProject.id : this.createId(),
        name: String(rawProject.name ?? "Untitled project").trim() || "Untitled project",
        createdAt: typeof rawProject.createdAt === "string" ? rawProject.createdAt : new Date().toISOString(),
        updatedAt: typeof rawProject.updatedAt === "string" ? rawProject.updatedAt : new Date().toISOString(),
        nodes,
      };
    }

    saveState(recordHistory = true) {
      if (recordHistory) {
        this.history.push(JSON.stringify(this.state));
        if (this.history.length > 50) this.history.shift();
        this.future = [];
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      this.updateHistoryButtons();
    }

    undo() {
      if (this.history.length < 2) return;
      const current = this.history.pop();
      this.future.push(current);
      this.state = this.normalizeState(JSON.parse(this.history[this.history.length - 1]));
      this.selectedNodeId = null;
      this.saveState(false);
      this.render();
    }

    redo() {
      const next = this.future.pop();
      if (!next) return;
      this.history.push(next);
      this.state = this.normalizeState(JSON.parse(next));
      this.selectedNodeId = null;
      this.saveState(false);
      this.render();
    }

    updateHistoryButtons() {
      this.elements.undoBtn.disabled = !this.history.length;
      this.elements.redoBtn.disabled = !this.future.length;
    }

    bindEvents() {
      this.elements.newProjectBtn.addEventListener("click", () => this.createProject());
      this.elements.renameProjectBtn.addEventListener("click", () => this.renameProject());
      this.elements.deleteProjectBtn.addEventListener("click", () => this.deleteProject());

      this.elements.addRootNodeBtn.addEventListener("click", () => this.addRootNode());
      this.elements.addChildNodeBtn.addEventListener("click", () => this.addChildNode());

      this.elements.exportBtn.addEventListener("click", () => this.exportCurrentProject());
      this.elements.exportAllBtn.addEventListener("click", () => this.exportAllProjects());
      this.elements.importBtn.addEventListener("click", () => this.elements.importInput.click());
      this.elements.importInput.addEventListener("change", (event) => this.importFile(event));
      this.elements.fitViewBtn.addEventListener("click", () => this.autoLayout());
      this.elements.simpleViewBtn.addEventListener("click", () => {
        this.simpleView = !this.simpleView;
        localStorage.setItem(SIMPLE_VIEW_STORAGE_KEY, String(this.simpleView));
        this.updateSimpleViewButton();
        this.renderNodes();
        this.renderConnections();
      });
      this.elements.resetViewBtn.addEventListener("click", () => this.resetView());
      this.elements.undoBtn.addEventListener("click", () => this.undo());
      this.elements.redoBtn.addEventListener("click", () => this.redo());
      document.querySelectorAll("[data-help-title]").forEach((button) => {
        button.addEventListener("click", () => {
          this.elements.helpDialogTitle.textContent = button.dataset.helpTitle;
          this.elements.helpDialogBody.textContent = button.dataset.helpBody;
          this.elements.helpDialog.showModal();
        });
      });

      this.elements.mindmapContainer.addEventListener("pointerdown", (event) => {
        if (event.target === this.elements.mindmapContainer || event.target === this.elements.connectionLayer) {
          if (event.button === 1 || event.shiftKey) {
            this.canvasPanState = { startX: event.clientX, startY: event.clientY, offsetX: this.view.offsetX, offsetY: this.view.offsetY };
            event.preventDefault();
            return;
          }
          this.selectNode(null);
        }
      });

      window.addEventListener("pointermove", (event) => {
        if (this.dragState) {
          this.handleDrag(event);
        } else if (this.canvasPanState) {
          this.view.offsetX = this.canvasPanState.offsetX + event.clientX - this.canvasPanState.startX;
          this.view.offsetY = this.canvasPanState.offsetY + event.clientY - this.canvasPanState.startY;
          this.renderViewport();
        }
      });
      
      window.addEventListener("pointerup", () => { this.finishDrag(); this.canvasPanState = null; });
      this.elements.mindmapContainer.addEventListener("wheel", (event) => this.handleZoom(event), { passive: false });
      window.addEventListener("resize", () => this.render());

      document.addEventListener("keydown", (event) => {
        if (event.target.matches("input, textarea")) {
          return;
        }

        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n") {
          event.preventDefault();
          this.addRootNode();
        }

        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
          event.preventDefault();
          event.shiftKey ? this.redo() : this.undo();
        }

        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
          event.preventDefault();
          this.redo();
        }

        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l") {
          event.preventDefault();
          this.autoLayout();
        }

        if (event.key === "Delete" || event.key === "Backspace") {
          if (this.selectedNodeId) {
            event.preventDefault();
            this.deleteNode(this.selectedNodeId);
          }
        }
      });
    }

    createProject() {
      const projectName = window.prompt("Name your new mindmap project:", `Project ${this.state.projects.length + 1}`);
      if (projectName === null) {
        return;
      }

      const trimmedName = projectName.trim();
      if (!trimmedName) {
        window.alert("A project needs a name.");
        return;
      }

      const now = new Date().toISOString();
      const project = {
        id: this.createId(),
        name: trimmedName,
        createdAt: now,
        updatedAt: now,
        nodes: [],
      };

      this.state.projects.push(project);
      this.state.currentProjectId = project.id;
      this.selectedNodeId = null;
      this.saveState();
      this.render();
    }

    renameProject() {
      const project = this.getCurrentProject();
      if (!project) {
        return;
      }

      const projectName = window.prompt("Rename project:", project.name);
      if (projectName === null) {
        return;
      }

      const trimmedName = projectName.trim();
      if (!trimmedName) {
        window.alert("A project needs a name.");
        return;
      }

      project.name = trimmedName;
      this.touchProject(project);
      this.saveState();
      this.render();
    }

    deleteProject() {
      const project = this.getCurrentProject();
      if (!project) {
        return;
      }

      if (!window.confirm(`Delete “${project.name}”? This cannot be undone unless you export a backup first.`)) {
        return;
      }

      this.state.projects = this.state.projects.filter((candidate) => candidate.id !== project.id);
      this.state.currentProjectId = this.state.projects[0]?.id || null;
      this.selectedNodeId = null;
      this.saveState();
      this.render();
    }

    switchProject(projectId) {
      if (!this.state.projects.some((project) => project.id === projectId)) {
        return;
      }

      this.state.currentProjectId = projectId;
      this.selectedNodeId = null;
      this.saveState();
      this.render();
    }

    addRootNode() {
      const project = this.getCurrentProject();
      if (!project) {
        window.alert("Create or select a project first.");
        return;
      }

      const rootCount = project.nodes.filter((node) => node.parentId === null).length;
      const node = this.createNode({
        label: rootCount === 0 ? project.name : "New idea",
        parentId: null,
        x: 0,
        y: 0,
      });

      const bounds = this.getCanvasBounds();
      node.x = rootCount === 0
        ? Math.max(CONTAINER_PADDING, (bounds.width - NODE_WIDTH) / 2)
        : this.clamp(node.x, CONTAINER_PADDING, Math.max(CONTAINER_PADDING, bounds.width - NODE_WIDTH - CONTAINER_PADDING));
      node.y = rootCount === 0
        ? Math.max(CONTAINER_PADDING, (bounds.height - NODE_HEIGHT) / 2)
        : this.clamp(node.y, CONTAINER_PADDING, Math.max(CONTAINER_PADDING, bounds.height - NODE_HEIGHT - CONTAINER_PADDING));
      project.nodes.push(node);
      this.touchProject(project);
      this.selectedNodeId = node.id;
      this.saveState();
      this.render();
      if (rootCount !== 0) {
        this.beginEditingNode(node.id);
      }
    }

    addChildNode(parentId = this.selectedNodeId) {
      const project = this.getCurrentProject();
      const parent = project?.nodes.find((node) => node.id === parentId);

      if (!project) {
        window.alert("Create or select a project first.");
        return;
      }

      if (!parent) {
        window.alert("Select a node before adding a child.");
        return;
      }

      const node = this.createNode({
        label: "New idea",
        parentId: parent.id,
        x: parent.x,
        y: parent.y,
      });

      const bounds = this.getCanvasBounds();
      node.x = this.clamp(parent.x + NODE_WIDTH + NODE_GAP_X, CONTAINER_PADDING, Math.max(CONTAINER_PADDING, bounds.width - NODE_WIDTH - CONTAINER_PADDING));
      node.y = this.clamp(parent.y + NODE_HEIGHT + NODE_GAP_Y, CONTAINER_PADDING, Math.max(CONTAINER_PADDING, bounds.height - NODE_HEIGHT - CONTAINER_PADDING));
      project.nodes.push(node);
      this.touchProject(project);
      this.selectedNodeId = node.id;
      this.saveState();
      this.render();
      this.beginEditingNode(node.id);
    }

    addSiblingNode(nodeId) {
      const project = this.getCurrentProject();
      const node = project?.nodes.find((candidate) => candidate.id === nodeId);
      if (!project || !node) {
        return;
      }

      const sibling = this.createNode({
        label: "New idea",
        parentId: node.parentId,
        x: node.x,
        y: node.y,
      });

      const bounds = this.getCanvasBounds();
      sibling.x = this.clamp(node.x + NODE_WIDTH + NODE_GAP_X, CONTAINER_PADDING, Math.max(CONTAINER_PADDING, bounds.width - NODE_WIDTH - CONTAINER_PADDING));
      sibling.y = this.clamp(node.y + NODE_HEIGHT + NODE_GAP_Y, CONTAINER_PADDING, Math.max(CONTAINER_PADDING, bounds.height - NODE_HEIGHT - CONTAINER_PADDING));
      project.nodes.push(sibling);
      this.touchProject(project);
      this.selectedNodeId = sibling.id;
      this.saveState();
      this.render();
      this.beginEditingNode(sibling.id);
    }

    createNode({ label, parentId, x, y }) {
      return {
        id: this.createId(),
        label,
        parentId,
        x,
        y,
        createdAt: new Date().toISOString(),
      };
    }

    deleteNode(nodeId) {
      const project = this.getCurrentProject();
      const node = project?.nodes.find((candidate) => candidate.id === nodeId);
      if (!project || !node) {
        return;
      }

      const childCount = this.getDescendantIds(project, nodeId).size - 1;
      const suffix = childCount ? ` and its ${childCount} descendant${childCount === 1 ? "" : "s"}` : "";
      if (!window.confirm(`Delete “${node.label}”${suffix}?`)) {
        return;
      }

      const idsToDelete = this.getDescendantIds(project, nodeId);
      project.nodes = project.nodes.filter((candidate) => !idsToDelete.has(candidate.id));
      this.selectedNodeId = null;
      this.touchProject(project);
      this.saveState();
      this.render();
    }

    getDescendantIds(project, startNodeId) {
      const ids = new Set([startNodeId]);
      let foundMore = true;

      while (foundMore) {
        foundMore = false;
        project.nodes.forEach((node) => {
          if (node.parentId && ids.has(node.parentId) && !ids.has(node.id)) {
            ids.add(node.id);
            foundMore = true;
          }
        });
      }

      return ids;
    }

    selectNode(nodeId) {
      this.selectedNodeId = nodeId;
      this.renderNodes();
      this.renderProjectSummary();
    }

    beginEditingNode(nodeId) {
      const nodeElement = this.elements.mindmapContainer.querySelector(`[data-node-id="${CSS.escape(nodeId)}"]`);
      if (!nodeElement) {
        return;
      }

      const input = nodeElement.querySelector(".node-input");
      nodeElement.classList.add("editing");
      input.focus();
      input.select();
    }

    saveNodeLabel(nodeId, label) {
      const project = this.getCurrentProject();
      const node = project?.nodes.find((candidate) => candidate.id === nodeId);
      if (!node) {
        return;
      }

      const trimmedLabel = label.trim();
      node.label = trimmedLabel || "Untitled node";
      this.touchProject(project);
      this.saveState();
      this.render();
    }

    startDrag(event, nodeId, nodeElement) {
      if (event.button !== 0 || event.target.closest("button, input, textarea, select")) {
        return;
      }

      const project = this.getCurrentProject();
      const node = project?.nodes.find((candidate) => candidate.id === nodeId);
      if (!node) {
        return;
      }

      this.selectNode(nodeId);
      const activeNodeElement = this.elements.mindmapContainer.querySelector(`[data-node-id="${CSS.escape(nodeId)}"]`);
      if (!activeNodeElement) {
        return;
      }

      const canvasBox = this.elements.mindmapContainer.getBoundingClientRect();
      this.dragState = {
        nodeId,
        startX: node.x,
        startY: node.y,
        offsetX: (event.clientX - canvasBox.left - this.view.offsetX) / this.view.scale - node.x,
        offsetY: (event.clientY - canvasBox.top - this.view.offsetY) / this.view.scale - node.y,
        nodeElement: activeNodeElement,
      };

      activeNodeElement.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    }

    handleDrag(event) {
      if (!this.dragState) {
        return;
      }

      const project = this.getCurrentProject();
      const node = project?.nodes.find((candidate) => candidate.id === this.dragState.nodeId);
      if (!node) {
        return;
      }

      const bounds = this.getCanvasBounds();
      const canvasBox = this.elements.mindmapContainer.getBoundingClientRect();
      const nextX = (event.clientX - canvasBox.left - this.view.offsetX) / this.view.scale - this.dragState.offsetX;
      const nextY = (event.clientY - canvasBox.top - this.view.offsetY) / this.view.scale - this.dragState.offsetY;

      const nodeWidth = this.dragState.nodeElement.offsetWidth || NODE_WIDTH;
      const nodeHeight = this.dragState.nodeElement.offsetHeight || NODE_HEIGHT;
      node.x = this.clamp(nextX, CONTAINER_PADDING, Math.max(CONTAINER_PADDING, bounds.width - nodeWidth - CONTAINER_PADDING));
      node.y = this.clamp(nextY, CONTAINER_PADDING, Math.max(CONTAINER_PADDING, bounds.height - nodeHeight - CONTAINER_PADDING));
      this.dragState.nodeElement.style.left = `${node.x}px`;
      this.dragState.nodeElement.style.top = `${node.y}px`;
      this.dragState.nodeElement.classList.add("dragging");
      this.renderConnections();
      this.touchProject(project);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    }

    finishDrag() {
      if (!this.dragState) {
        return;
      }

      const project = this.getCurrentProject();
      if (project) {
        this.touchProject(project);
        this.saveState();
      }

      this.dragState.nodeElement?.classList.remove("dragging");
      this.dragState = null;
    }

    render() {
      this.updateSimpleViewButton();
      this.renderProjectList();
      this.renderProjectSummary();
      this.renderNodes();
    }

    renderProjectList() {
      const { projectList } = this.elements;
      projectList.replaceChildren();

      if (!this.state.projects.length) {
        const emptyItem = document.createElement("li");
        emptyItem.className = "project-item";
        emptyItem.innerHTML = "<strong>No projects yet</strong><span>Create one to start mapping.</span>";
        projectList.append(emptyItem);
        return;
      }

      this.state.projects.forEach((project) => {
        const item = document.createElement("li");
        item.className = `project-item${project.id === this.state.currentProjectId ? " active" : ""}`;
        item.tabIndex = 0;

        const title = document.createElement("strong");
        title.textContent = project.name;

        const details = document.createElement("span");
        details.textContent = `${project.nodes.length} node${project.nodes.length === 1 ? "" : "s"} · updated ${this.formatDate(project.updatedAt)}`;

        item.append(title, details);
        item.addEventListener("click", () => this.switchProject(project.id));
        item.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            this.switchProject(project.id);
          }
        });

        projectList.append(item);
      });
    }

    renderProjectSummary() {
      const project = this.getCurrentProject();
      const hasProject = Boolean(project);

      this.elements.currentProjectName.textContent = project?.name || "No project selected";
      this.elements.nodeCountBadge.textContent = `${project?.nodes.length || 0} node${project?.nodes.length === 1 ? "" : "s"}`;

      this.elements.exportBtn.disabled = !hasProject;
      this.elements.exportAllBtn.disabled = !this.state.projects.length;
      this.elements.addRootNodeBtn.disabled = !hasProject;
      this.elements.addChildNodeBtn.disabled = !hasProject || !this.selectedNodeId;
      this.elements.renameProjectBtn.disabled = !hasProject;
      this.elements.deleteProjectBtn.disabled = !hasProject;
      this.elements.fitViewBtn.disabled = !hasProject;

      if (!hasProject) {
        this.elements.selectionInfo.innerHTML = "<span class='help-icon'>ℹ️</span>";
      }
    }

    renderNodes() {
      const project = this.getCurrentProject();
      const { mindmapContainer, connectionLayer, emptyState } = this.elements;

      Array.from(mindmapContainer.querySelectorAll(".node")).forEach((node) => node.remove());
      connectionLayer.replaceChildren();

      const hasNodes = Boolean(project?.nodes.length);
      emptyState.hidden = true;

      if (!project || !hasNodes) {
        return;
      }

      project.nodes.forEach((node) => {
        const nodeElement = this.elements.nodeTemplate.content.firstElementChild.cloneNode(true);
        const labelElement = nodeElement.querySelector(".node-label");
        const inputElement = nodeElement.querySelector(".node-input");

        nodeElement.dataset.nodeId = node.id;
        nodeElement.style.left = `${node.x}px`;
        nodeElement.style.top = `${node.y}px`;
        nodeElement.classList.toggle("selected", node.id === this.selectedNodeId);
        nodeElement.classList.toggle("simple-view-node", this.simpleView);
        nodeElement.dataset.color = node.color || "violet";
        labelElement.textContent = node.label;
        inputElement.value = node.label;
        nodeElement.querySelectorAll(".color-swatch").forEach((swatch) => {
          swatch.classList.toggle("active", swatch.dataset.color === (node.color || "violet"));
        });

        nodeElement.addEventListener("click", (event) => {
          event.stopPropagation();
          this.selectNode(node.id);
        });

        nodeElement.addEventListener("dblclick", (event) => {
          if (!event.target.closest("button")) {
            this.beginEditingNode(node.id);
          }
        });

        nodeElement.addEventListener("keydown", (event) => {
          if (event.key === "Enter" && !nodeElement.classList.contains("editing")) {
            this.beginEditingNode(node.id);
          }
        });

        nodeElement.addEventListener("pointerdown", (event) => {
          this.startDrag(event, node.id, nodeElement);
        });

        nodeElement.querySelectorAll("[data-action]").forEach((button) => {
          button.addEventListener("click", (event) => {
            event.stopPropagation();
            const action = button.dataset.action;

            if (action === "edit-label") {
              this.beginEditingNode(node.id);
            } else if (action === "add-child") {
              this.addChildNode(node.id);
            } else if (action === "add-sibling") {
              this.addSiblingNode(node.id);
            } else if (action === "delete-node") {
              this.deleteNode(node.id);
            }
          });
        });

        inputElement.addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            inputElement.blur();
          }
          if (event.key === "Escape") {
            inputElement.value = node.label;
            nodeElement.classList.remove("editing");
          }
        });

        inputElement.addEventListener("blur", () => {
          this.saveNodeLabel(node.id, inputElement.value);
        });

        nodeElement.querySelectorAll(".color-swatch").forEach((swatch) => {
          swatch.addEventListener("click", (event) => {
            event.stopPropagation();
            this.updateNode(node.id, { color: swatch.dataset.color });
          });
        });

        mindmapContainer.append(nodeElement);
      });

      this.renderConnections();
    }

    updateNode(nodeId, changes) {
      const project = this.getCurrentProject();
      const node = project?.nodes.find((candidate) => candidate.id === nodeId);
      if (!node) return;
      Object.assign(node, changes);
      this.touchProject(project);
      this.saveState();
      this.render();
    }

    handleZoom(event) {
      event.preventDefault();
      const direction = event.deltaY < 0 ? 1.1 : 0.9;
      this.view.scale = this.clamp(this.view.scale * direction, 0.5, 2.2);
      this.renderViewport();
      this.renderConnections();
    }

    resetView() {
      this.view = { scale: 1, offsetX: 0, offsetY: 0 };
      this.renderViewport();
      this.renderConnections();
    }

    renderViewport() {
      const nodes = this.elements.mindmapContainer.querySelectorAll(".node");
      nodes.forEach((nodeElement) => {
        const node = this.getCurrentProject()?.nodes.find((candidate) => candidate.id === nodeElement.dataset.nodeId);
        if (!node) return;
        nodeElement.style.transform = `translate(${this.view.offsetX}px, ${this.view.offsetY}px) scale(${this.view.scale})`;
        nodeElement.style.transformOrigin = "top left";
      });
      this.elements.connectionLayer.style.transform = `translate(${this.view.offsetX}px, ${this.view.offsetY}px) scale(${this.view.scale})`;
      this.elements.connectionLayer.style.transformOrigin = "top left";
    }

    renderConnections() {
      const project = this.getCurrentProject();
      const { connectionLayer } = this.elements;
      connectionLayer.replaceChildren();

      if (!project) {
        return;
      }

      const nodesById = new Map(project.nodes.map((node) => [node.id, node]));
      const namespace = "http://www.w3.org/2000/svg";
      const bounds = this.getCanvasBounds();

      connectionLayer.setAttribute("viewBox", `0 0 ${bounds.width} ${bounds.height}`);
      connectionLayer.style.width = `${bounds.width}px`;
      connectionLayer.style.height = `${bounds.height}px`;

      project.nodes.forEach((node) => {
        const parent = node.parentId ? nodesById.get(node.parentId) : null;
        if (!parent) {
          return;
        }

        const parentElement = this.elements.mindmapContainer.querySelector(`[data-node-id="${CSS.escape(parent.id)}"]`);
        const childElement = this.elements.mindmapContainer.querySelector(`[data-node-id="${CSS.escape(node.id)}"]`);
        const layerBox = connectionLayer.getBoundingClientRect();
        const parentBox = parentElement?.getBoundingClientRect();
        const childBox = childElement?.getBoundingClientRect();
        const scale = this.view.scale || 1;
        const parentCenterX = parentBox
          ? (parentBox.left - layerBox.left + parentBox.width / 2) / scale
          : parent.x + NODE_WIDTH / 2;
        const parentCenterY = parentBox
          ? (parentBox.top - layerBox.top + parentBox.height / 2) / scale
          : parent.y + NODE_HEIGHT / 2;
        const childCenterX = childBox
          ? (childBox.left - layerBox.left + childBox.width / 2) / scale
          : node.x + NODE_WIDTH / 2;
        const childCenterY = childBox
          ? (childBox.top - layerBox.top + childBox.height / 2) / scale
          : node.y + NODE_HEIGHT / 2;
        const deltaX = childCenterX - parentCenterX;
        const deltaY = childCenterY - parentCenterY;
        const parentWidth = parentBox ? parentBox.width / scale : NODE_WIDTH;
        const parentHeight = parentBox ? parentBox.height / scale : NODE_HEIGHT;
        const childWidth = childBox ? childBox.width / scale : NODE_WIDTH;
        const childHeight = childBox ? childBox.height / scale : NODE_HEIGHT;

        let startX = parentCenterX;
        let startY = parentCenterY;
        let endX = childCenterX;
        let endY = childCenterY;
        let controlOffset;

        if (Math.abs(deltaX) >= Math.abs(deltaY)) {
          const direction = deltaX >= 0 ? 1 : -1;
          startX += direction * parentWidth / 2;
          endX -= direction * childWidth / 2;
          controlOffset = Math.max(40, Math.abs(endX - startX) * 0.38);
        } else {
          const direction = deltaY >= 0 ? 1 : -1;
          startY += direction * parentHeight / 2;
          endY -= direction * childHeight / 2;
          controlOffset = Math.max(40, Math.abs(endY - startY) * 0.38);
        }

        const line = document.createElementNS(namespace, "path");
        line.setAttribute("class", "connection-line");
        line.setAttribute(
          "d",
          Math.abs(deltaX) >= Math.abs(deltaY)
            ? `M ${startX} ${startY} C ${startX + (deltaX >= 0 ? controlOffset : -controlOffset)} ${startY}, ${endX - (deltaX >= 0 ? controlOffset : -controlOffset)} ${endY}, ${endX} ${endY}`
            : `M ${startX} ${startY} C ${startX} ${startY + (deltaY >= 0 ? controlOffset : -controlOffset)}, ${endX} ${endY - (deltaY >= 0 ? controlOffset : -controlOffset)}, ${endX} ${endY}`
        );
        connectionLayer.append(line);
      });
      this.renderViewport();
    }

    autoLayout() {
      const project = this.getCurrentProject();
      if (!project) {
        return;
      }

      this.autoLayoutProject(project);
      this.touchProject(project);
      this.saveState();
      this.render();
      this.renderConnections();
    }

    autoLayoutProject(project) {
      if (!project.nodes.length) {
        return;
      }

      const bounds = this.getCanvasBounds();
      const roots = project.nodes.filter((node) => node.parentId === null);
      const trees = roots.length ? roots : [project.nodes[0]];

      const nodesById = new Map(project.nodes.map((node) => [node.id, node]));
      const childrenMap = new Map(project.nodes.map((node) => [node.id, []]));
      project.nodes.forEach((node) => {
        if (node.parentId && childrenMap.has(node.parentId)) {
          childrenMap.get(node.parentId).push(node);
        }
      });

      const measured = new Map();

      const measureTree = (nodeId) => {
        const children = childrenMap.get(nodeId) || [];
        if (!children.length) {
          measured.set(nodeId, NODE_HEIGHT);
          return NODE_HEIGHT;
        }

        const total = children.reduce((sum, child) => sum + measureTree(child.id), 0) + NODE_GAP_Y * (children.length - 1);
        const size = Math.max(NODE_HEIGHT, total);
        measured.set(nodeId, size);
        return size;
      };

      trees.forEach((root) => measureTree(root.id));

      const totalHeight = trees.reduce((sum, root) => sum + (measured.get(root.id) || NODE_HEIGHT), 0)
        + NODE_GAP_Y * Math.max(0, trees.length - 1);

      let currentY = Math.max(CONTAINER_PADDING, (bounds.height - totalHeight) / 2);

      const placeTree = (nodeId, depth, topY) => {
        const node = nodesById.get(nodeId);
        const span = measured.get(nodeId) || NODE_HEIGHT;
        node.x = this.clamp(
          CONTAINER_PADDING + depth * (NODE_WIDTH + NODE_GAP_X),
          CONTAINER_PADDING,
          Math.max(CONTAINER_PADDING, bounds.width - NODE_WIDTH - CONTAINER_PADDING)
        );
        node.y = this.clamp(
          topY + span / 2 - NODE_HEIGHT / 2,
          CONTAINER_PADDING,
          Math.max(CONTAINER_PADDING, bounds.height - NODE_HEIGHT - CONTAINER_PADDING)
        );

        const children = childrenMap.get(nodeId) || [];
        let childY = topY;
        children.forEach((child) => {
          const childSpan = measured.get(child.id) || NODE_HEIGHT;
          placeTree(child.id, depth + 1, childY);
          childY += childSpan + NODE_GAP_Y;
        });
      };

      trees.forEach((root) => {
        const span = measured.get(root.id) || NODE_HEIGHT;
        placeTree(root.id, 0, currentY);
        currentY += span + NODE_GAP_Y;
      });

      this.fitNodesIntoViewport(project);
    }

    fitNodesIntoViewport(project) {
      if (!project.nodes.length) {
        return;
      }

      const bounds = this.getCanvasBounds();
      const minX = Math.min(...project.nodes.map((node) => node.x));
      const minY = Math.min(...project.nodes.map((node) => node.y));
      const maxX = Math.max(...project.nodes.map((node) => node.x + NODE_WIDTH));
      const maxY = Math.max(...project.nodes.map((node) => node.y + NODE_HEIGHT));

      const availableWidth = Math.max(1, bounds.width - CONTAINER_PADDING * 2);
      const availableHeight = Math.max(1, bounds.height - CONTAINER_PADDING * 2);
      const contentWidth = Math.max(1, maxX - minX);
      const contentHeight = Math.max(1, maxY - minY);

      const scale = Math.min(1, availableWidth / contentWidth, availableHeight / contentHeight);

      project.nodes.forEach((node) => {
        const scaledX = CONTAINER_PADDING + (node.x - minX) * scale;
        const scaledY = CONTAINER_PADDING + (node.y - minY) * scale;

        node.x = this.clamp(
          scaledX,
          CONTAINER_PADDING,
          Math.max(CONTAINER_PADDING, bounds.width - NODE_WIDTH - CONTAINER_PADDING)
        );
        node.y = this.clamp(
          scaledY,
          CONTAINER_PADDING,
          Math.max(CONTAINER_PADDING, bounds.height - NODE_HEIGHT - CONTAINER_PADDING)
        );
      });
    }

    getCanvasBounds() {
      const rect = this.elements.mindmapContainer.getBoundingClientRect();
      return {
        width: Math.max(320, Math.round(rect.width || 320)),
        height: Math.max(360, Math.round(rect.height || 360)),
      };
    }

    exportCurrentProject() {
      const project = this.getCurrentProject();
      if (!project) {
        return;
      }

      this.downloadJson(
        {
          type: "mindmap-studio-project",
          version: SCHEMA_VERSION,
          exportedAt: new Date().toISOString(),
          project,
        },
        `${this.toFilename(project.name)}-mindmap.json`
      );
    }

    exportAllProjects() {
      this.downloadJson(
        {
          type: "mindmap-studio-backup",
          version: SCHEMA_VERSION,
          exportedAt: new Date().toISOString(),
          currentProjectId: this.state.currentProjectId,
          projects: this.state.projects,
        },
        `mindmap-studio-backup-${this.formatFileDate()}.json`
      );
    }

    downloadJson(data, filename) {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    }

    async importFile(event) {
      const [file] = event.target.files;
      event.target.value = "";

      if (!file) {
        return;
      }

      try {
        const parsed = JSON.parse(await file.text());
        const incomingProjects = this.getImportProjects(parsed);

        if (!incomingProjects.length) {
          throw new Error("The selected file does not contain a valid mindmap project.");
        }

        const normalizedProjects = incomingProjects.map((project) => this.normalizeProject(project));
        const names = this.uniqueProjectNames(normalizedProjects);
        const importMode = normalizedProjects.length > 1 ? "backup" : "project";

        normalizedProjects.forEach((project, index) => {
          const sourceProject = incomingProjects[index];
          const idMap = new Map();

          project.id = this.createId();
          project.name = names[index];
          project.nodes.forEach((node, nodeIndex) => {
            const originalId = sourceProject?.nodes?.[nodeIndex]?.id ?? node.id;
            const newId = this.createId();
            idMap.set(originalId, newId);
            node.id = newId;
          });

          project.nodes.forEach((node, nodeIndex) => {
            const oldParentId = sourceProject?.nodes?.[nodeIndex]?.parentId;
            node.parentId = idMap.get(oldParentId) || null;
          });

          this.autoLayoutProject(project);
          project.updatedAt = new Date().toISOString();
          this.state.projects.push(project);
        });

        this.state.currentProjectId = this.state.projects[this.state.projects.length - 1].id;
        this.selectedNodeId = null;
        this.saveState();
        this.render();
        window.alert(`${normalizedProjects.length} ${importMode === "backup" ? "project(s) were" : "project was"} imported successfully.`);
      } catch (error) {
        window.alert(`Import failed: ${error.message}`);
      }
    }

    getImportProjects(parsed) {
      if (parsed?.type === "mindmap-studio-project" && parsed.project) {
        return [parsed.project];
      }

      if (parsed?.type === "mindmap-studio-backup" && Array.isArray(parsed.projects)) {
        return parsed.projects;
      }

      if (parsed?.nodes && Array.isArray(parsed.nodes)) {
        return [parsed];
      }

      if (Array.isArray(parsed?.projects)) {
        return parsed.projects;
      }

      return [];
    }

    uniqueProjectNames(projects) {
      const takenNames = new Set(this.state.projects.map((project) => project.name.toLocaleLowerCase()));

      return projects.map((project) => {
        const baseName = project.name || "Imported project";
        let candidate = baseName;
        let count = 2;

        while (takenNames.has(candidate.toLocaleLowerCase())) {
          candidate = `${baseName} (${count})`;
          count += 1;
        }

        takenNames.add(candidate.toLocaleLowerCase());
        return candidate;
      });
    }

    getCurrentProject() {
      return this.state.projects.find((project) => project.id === this.state.currentProjectId) || null;
    }

    touchProject(project) {
      project.updatedAt = new Date().toISOString();
    }

    createId() {
      if (window.crypto?.randomUUID) {
        return window.crypto.randomUUID();
      }

      return `mindmap-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }

    formatDate(value) {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        return "recently";
      }

      return new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
      }).format(date);
    }

    formatFileDate() {
      return new Date().toISOString().slice(0, 10);
    }

    toFilename(value) {
      return value
        .toLocaleLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "mindmap-project";
    }

    clamp(value, min, max) {
      return Math.min(Math.max(value, min), max);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    new MindmapStudio();
  });
})();
