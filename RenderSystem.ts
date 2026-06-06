/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { DragStateManager } from './DragStateManager';
import { GeomBuilder } from './rendering/GeomBuilder';
import { MujocoData, MujocoModel, MujocoModule } from './types';

/**
 * RenderSystem
 * RESPONSIBILITY: Managing the 3D Scene Graph with a light spatial aesthetic.
 */
export class RenderSystem {
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls; 
    
    simGroup: THREE.Group;   
    bodies: Array<THREE.Group> = []; 
    
    ambientLight!: THREE.AmbientLight;
    customLights: { light: THREE.PointLight; helper: THREE.Mesh; control: TransformControls; name: string; baseIntensity: number; }[] = [];
    contactMarkers!: THREE.InstancedMesh; 
    
    erGroup: THREE.Group;
    successGroup: THREE.Group;
    reachGroup: THREE.Group;
    private raycaster = new THREE.Raycaster();

    private dummy = new THREE.Object3D(); 
    private container: HTMLElement;
    private geomBuilder: GeomBuilder;
    private grid!: THREE.GridHelper;
    private gridVisible = true;
    private collisionOverlayVisible = false;
    private showProximityAlert = false;
    followModeEnabled = false;
    public inNoGoZone = false;
    public totalTcpDistance = 0;
    private lastTcpPos = new THREE.Vector3();

    gripperCamera: THREE.PerspectiveCamera;
    gripperRenderTarget: THREE.WebGLRenderTarget;

    private thermalCanvas: HTMLCanvasElement;
    private thermalCtx: CanvasRenderingContext2D;
    private thermalTexture: THREE.CanvasTexture;
    private thermalPlane: THREE.Mesh;
    private heatmapCanvas: HTMLCanvasElement;
    private heatmapCtx: CanvasRenderingContext2D;
    private heatmapTexture: THREE.CanvasTexture;
    private heatmapPlane: THREE.Mesh;

    private isAnimatingCamera = false;
    private camAnimStartPos = new THREE.Vector3();
    private camAnimStartRot = new THREE.Quaternion();
    private camAnimStartTarget = new THREE.Vector3();
    private camAnimTargetPos = new THREE.Vector3();
    private camAnimTargetRot = new THREE.Quaternion();
    private camAnimEndTarget = new THREE.Vector3();
    private camAnimStartTime = 0;
    private camAnimDuration = 0;

    constructor(container: HTMLElement, mujoco: MujocoModule) {
        this.container = container;
        this.geomBuilder = new GeomBuilder(mujoco);
        
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xdbeafe); 
        
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance", preserveDrawingBuffer: true });
        this.renderer.setSize(container.clientWidth, container.clientHeight);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.renderer.shadowMap.enabled = true; 
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(this.renderer.domElement);

        this.camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);
        this.camera.up.set(0, 0, 1); 
        this.camera.position.set(2, -1.5, 2.5);
        this.camera.lookAt(0, 0, 0);

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true; 
        this.controls.dampingFactor = 0.1;
        this.controls.minDistance = 0.1; 
        this.controls.maxDistance = 100;
        this.controls.target.set(0, 0, 0);

        this.gripperCamera = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
        this.gripperCamera.up.set(0, -1, 0);
        
        this.gripperRenderTarget = new THREE.WebGLRenderTarget(256, 256, {
            format: THREE.RGBAFormat,
            type: THREE.UnsignedByteType,
        });

        this.simGroup = new THREE.Group();
        this.scene.add(this.simGroup);

        this.erGroup = new THREE.Group();
        this.scene.add(this.erGroup);

        this.successGroup = new THREE.Group();
        this.scene.add(this.successGroup);

        this.reachGroup = new THREE.Group();
        const reachGeo = new THREE.SphereGeometry(0.85, 32, 32);
        const reachMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.1, wireframe: true });
        const reachMesh = new THREE.Mesh(reachGeo, reachMat);
        reachMesh.position.set(0, 0, 0.3); // Base offset adjustment
        this.reachGroup.add(reachMesh);
        this.reachGroup.visible = false;
        this.scene.add(this.reachGroup);

        // Thermal Map Plane
        this.thermalCanvas = document.createElement('canvas');
        this.thermalCanvas.width = 512;
        this.thermalCanvas.height = 512;
        this.thermalCtx = this.thermalCanvas.getContext('2d')!;
        this.thermalCtx.fillStyle = 'rgba(0,0,0,0)';
        this.thermalCtx.fillRect(0, 0, 512, 512);

        this.thermalTexture = new THREE.CanvasTexture(this.thermalCanvas);
        this.thermalPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(5, 5),
            new THREE.MeshBasicMaterial({ map: this.thermalTexture, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
        );
        this.thermalPlane.position.z = -0.002;
        this.scene.add(this.thermalPlane);

        // Heatmap for collisions/proximity
        this.heatmapCanvas = document.createElement('canvas');
        this.heatmapCanvas.width = 512;
        this.heatmapCanvas.height = 512;
        this.heatmapCtx = this.heatmapCanvas.getContext('2d')!;
        this.heatmapCtx.fillStyle = 'rgba(0,0,0,0)';
        this.heatmapCtx.fillRect(0, 0, 512, 512);

        this.heatmapTexture = new THREE.CanvasTexture(this.heatmapCanvas);
        this.heatmapPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(5, 5),
            new THREE.MeshBasicMaterial({ map: this.heatmapTexture, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
        );
        this.heatmapPlane.position.z = -0.001;
        this.heatmapPlane.visible = false;
        this.scene.add(this.heatmapPlane);

        this.initContactMarkers();
        this.initGrid();
        
        window.addEventListener('resize', this.onResize);
    }

    private initGrid() {
        if (this.grid) this.scene.remove(this.grid);
        // Halved grid size to 5x5 as requested
        this.grid = new THREE.GridHelper(5, 50, 0xbfdbfe, 0xeff6ff);
        this.grid.rotation.x = Math.PI / 2;
        this.grid.position.z = -0.001;
        if (this.gridVisible) this.scene.add(this.grid);
    }

    setGridVisible(visible: boolean) {
        this.gridVisible = visible;
        if (visible) {
            this.scene.add(this.grid);
        } else {
            this.scene.remove(this.grid);
        }
    }

    setReachVisible(visible: boolean) {
        this.reachGroup.visible = visible;
    }

    setProximityAlertVisible(visible: boolean) {
        this.showProximityAlert = visible;
    }

    setCollisionOverlayVisible(visible: boolean) {
        this.collisionOverlayVisible = visible;
        this.heatmapPlane.visible = visible;
        this.simGroup.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                if (visible) {
                    if (!child.userData.origMaterial) {
                        child.userData.origMaterial = child.material;
                    }
                    if (!child.userData.collisionMat) {
                        child.userData.collisionMat = new THREE.MeshStandardMaterial({ 
                            color: 0xef4444, 
                            transparent: true, 
                            opacity: 0.5, 
                            wireframe: true 
                        });
                    }
                    child.material = child.userData.collisionMat;
                } else {
                    if (child.userData.origMaterial) {
                        child.material = child.userData.origMaterial;
                    }
                }
            }
        });
    }

    clearSuccessIndicators() {
        while (this.successGroup.children.length > 0) {
            const child = this.successGroup.children[0];
            this.successGroup.remove(child);
        }
    }

    removeLastSuccessIndicator() {
        if (this.successGroup.children.length > 0) {
            const lastChild = this.successGroup.children[this.successGroup.children.length - 1];
            this.successGroup.remove(lastChild);
        }
    }

    addSuccessIndicator(pos: THREE.Vector3) {
        // Create a green translucent ring outline
        const geometry = new THREE.TorusGeometry(0.04, 0.005, 16, 32);
        const material = new THREE.MeshStandardMaterial({ 
            color: 0x10b981, // Emerald 500
            emissive: 0x059669, 
            transparent: true,
            opacity: 0.8
        });
        const badge = new THREE.Mesh(geometry, material);
        badge.position.copy(pos);
        // Lie flat on the surface
        badge.rotation.x = Math.PI / 2;
        this.successGroup.add(badge);
    }

    takeSnapshot() {
        this.renderer.render(this.scene, this.camera);
        return this.renderer.domElement.toDataURL("image/png");
    }

    setDarkMode(enabled: boolean) {
        if (enabled) {
            this.scene.background = new THREE.Color(0x020617);
            this.scene.remove(this.grid);
            this.grid = new THREE.GridHelper(5, 50, 0x1e293b, 0x0f172a);
            this.grid.rotation.x = Math.PI / 2;
            this.grid.position.z = -0.001;
            if (this.gridVisible) this.scene.add(this.grid);
        } else {
            this.scene.background = new THREE.Color(0xdbeafe);
            this.scene.remove(this.grid);
            this.grid = new THREE.GridHelper(5, 50, 0xbfdbfe, 0xeff6ff);
            this.grid.rotation.x = Math.PI / 2;
            this.grid.position.z = -0.001;
            if (this.gridVisible) this.scene.add(this.grid);
        }
    }

    initScene(mjModel: MujocoModel) {
        this.bodies.forEach(b => this.simGroup.remove(b));
        this.bodies = [];
        
        for (let i = 0; i < mjModel.nbody; i++) {
            const grp = new THREE.Group(); 
            grp.userData.bodyID = i; 
            this.bodies.push(grp); 
            this.simGroup.add(grp);
        }

        for (let g = 0; g < mjModel.ngeom; g++) {
            const mesh = this.geomBuilder.create(mjModel, g);
            if (mesh) {
                this.bodies[mjModel.geom_bodyid[g]].add(mesh);
            }
        }
    }

    initLights(dragStateManager: DragStateManager) {
        const main = new THREE.DirectionalLight(0xffffff, 1.2); 
        main.position.set(1, 2, 5); 
        main.castShadow = true; 
        main.shadow.mapSize.set(2048, 2048); 
        main.shadow.bias = -0.0001; 
        this.simGroup.add(main);
        
        const fill = new THREE.DirectionalLight(0xffffff, 0.8); 
        fill.position.set(-1, -1, 3); 
        this.simGroup.add(fill);
        
        this.ambientLight = new THREE.AmbientLight(0xffffff, 0.7); 
        this.simGroup.add(this.ambientLight);
    }

    update(mjData: MujocoData, showContacts: boolean) {
        if (this.isAnimatingCamera) {
            const now = performance.now();
            const progress = Math.min((now - this.camAnimStartTime) / this.camAnimDuration, 1.0);
            
            // Premium easeOutQuint for smoother, premium feeling
            const ease = 1 - Math.pow(1 - progress, 5);
            
            this.camera.position.lerpVectors(this.camAnimStartPos, this.camAnimTargetPos, ease);
            this.camera.quaternion.slerpQuaternions(this.camAnimStartRot, this.camAnimTargetRot, ease);
            this.controls.target.lerpVectors(this.camAnimStartTarget, this.camAnimEndTarget, ease);
            if (progress >= 1.0) {
                this.isAnimatingCamera = false;
                this.camera.position.copy(this.camAnimTargetPos);
                this.camera.quaternion.copy(this.camAnimTargetRot);
                this.controls.target.copy(this.camAnimEndTarget);
                this.controls.update();
            }
        } else {
            this.controls.update(); 
        }
        
        const tcpPos = new THREE.Vector3(mjData.xpos[10 * 3], mjData.xpos[10 * 3 + 1], mjData.xpos[10 * 3 + 2]);
        if (this.lastTcpPos.lengthSq() > 0) {
            this.totalTcpDistance += this.lastTcpPos.distanceTo(tcpPos);
        }
        this.lastTcpPos.copy(tcpPos);

        let hasProximityRisk = false;

        // Follow mode logic
        if (this.followModeEnabled && !this.isAnimatingCamera) {
            this.controls.target.lerp(tcpPos, 0.1);
        }

        // No-Go Zone Logic (e.g. x > 0.4 and y > 0.4)
        this.inNoGoZone = (tcpPos.x > 0.4 && tcpPos.y > 0.4);

        for (let i = 0; i < this.bodies.length; i++) {
            if (this.bodies[i]) {
                const bPos = new THREE.Vector3(mjData.xpos[i * 3], mjData.xpos[i * 3 + 1], mjData.xpos[i * 3 + 2]);
                this.bodies[i].position.copy(bPos);
                this.bodies[i].quaternion.set(mjData.xquat[i * 4 + 1], mjData.xquat[i * 4 + 2], mjData.xquat[i * 4 + 3], mjData.xquat[i * 4]);
                this.bodies[i].updateMatrixWorld();
                
                if (i === 10) {
                    // Attach gripper camera to TCP
                    this.gripperCamera.position.copy(bPos);
                    this.gripperCamera.quaternion.copy(this.bodies[i].quaternion);
                    // Slight offset so we don't look directly into the gripper mesh
                    this.gripperCamera.translateZ(-0.05);
                }

                // 11 is link7, objects are after link7/hand. Let's assume > 11 are objects like cubes
                if (i > 11) {
                    if (this.showProximityAlert) {
                        const dist = bPos.distanceTo(tcpPos);
                        const inRange = dist < 0.25; // 25cm alert radius
                        
                        if (inRange) {
                            hasProximityRisk = true;
                            // Map world coordinates to heatmap canvas (size 5x5, mapping to 2.5)
                            if (this.heatmapPlane.visible) {
                                const px = ((bPos.x + 2.5) / 5.0) * 512;
                                const py = ((bPos.y + 2.5) / 5.0) * 512;
                                if (px >= 0 && px < 512 && py >= 0 && py < 512) {
                                    const grad = this.heatmapCtx.createRadialGradient(px, py, 0, px, py, 15);
                                    grad.addColorStop(0, 'rgba(255, 0, 0, 0.05)');
                                    grad.addColorStop(1, 'rgba(255, 0, 0, 0)');
                                    this.heatmapCtx.fillStyle = grad;
                                    this.heatmapCtx.beginPath();
                                    this.heatmapCtx.arc(px, py, 15, 0, 2 * Math.PI);
                                    this.heatmapCtx.fill();
                                    this.heatmapTexture.needsUpdate = true;
                                }
                            }
                        }

                        this.bodies[i].traverse((child) => {
                            if (child instanceof THREE.Mesh) {
                                if (child.userData.origHex === undefined) {
                                    child.userData.origHex = child.material.color ? child.material.color.getHex() : 0xffffff;
                                }
                                if (inRange) {
                                    if (child.material.color) child.material.color.setHex(0xff0000); 
                                    if (child.material.emissive) child.material.emissive.setHex(0x550000);
                                } else {
                                    if (child.material.color) child.material.color.setHex(child.userData.origHex);
                                    if (child.material.emissive) child.material.emissive.setHex(0x000000);
                                }
                            }
                        });
                    } else {
                        // Restore colors if alert is disabled
                        this.bodies[i].traverse((child) => {
                            if (child instanceof THREE.Mesh && child.userData.origHex !== undefined) {
                                if (child.material.color) child.material.color.setHex(child.userData.origHex);
                                if (child.material.emissive) child.material.emissive.setHex(0x000000);
                            }
                        });
                    }
                }
            }
        }
        this.updateContacts(mjData, showContacts);
        
        if (hasProximityRisk) {
            const u = (tcpPos.x + 2.5) / 5.0; // [-2.5, 2.5] -> [0, 1]
            const v = 1.0 - ((tcpPos.y + 2.5) / 5.0);
            if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
                const px = u * 512;
                const py = v * 512;
                const grad = this.thermalCtx.createRadialGradient(px, py, 0, px, py, 15);
                grad.addColorStop(0, 'rgba(239, 68, 68, 0.2)'); // stronger red
                grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
                this.thermalCtx.fillStyle = grad;
                this.thermalCtx.beginPath();
                this.thermalCtx.arc(px, py, 15, 0, Math.PI * 2);
                this.thermalCtx.fill();
                this.thermalTexture.needsUpdate = true;
            }
        }

        const time = performance.now() / 1000;
        this.erGroup.children.forEach((child, i) => {
            child.position.z = child.userData.baseZ + Math.sin(time * 3 + i) * 0.05;
        });

        // Render Gripper Camera
        this.renderer.setRenderTarget(this.gripperRenderTarget);
        this.renderer.render(this.scene, this.gripperCamera);
        this.renderer.setRenderTarget(null); // Reset

        this.renderer.render(this.scene, this.camera); 
    }

    private initContactMarkers() {
        this.contactMarkers = new THREE.InstancedMesh(
            new THREE.SphereGeometry(0.02, 8, 8), 
            new THREE.MeshStandardMaterial({ color: 0x4f46e5, emissive: 0x312e81, roughness: 0.5 }), 
            500 
        );
        this.contactMarkers.count = 0; 
        this.contactMarkers.visible = false; 
        this.simGroup.add(this.contactMarkers);
    }

    private updateContacts(mjData: MujocoData, show: boolean) {
        if (!show || !mjData.ncon) { this.contactMarkers.count = 0; return; }
        const count = Math.min(mjData.ncon, this.contactMarkers.instanceMatrix.count);
        this.contactMarkers.count = count; 
        this.contactMarkers.visible = count > 0;
        for (let i = 0; i < count; i++) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const con = (mjData.contact as any)[i] || (mjData.contact as any).get(i);
            if (con?.pos) { 
                this.dummy.position.set(con.pos[0], con.pos[1], con.pos[2]); 
                this.dummy.updateMatrix(); 
                this.contactMarkers.setMatrixAt(i, this.dummy.matrix); 
            }
        }
        this.contactMarkers.instanceMatrix.needsUpdate = true; 
    }

    moveCameraTo(position: THREE.Vector3, target: THREE.Vector3, durationMs: number): Promise<void> {
        return new Promise((resolve) => {
            this.isAnimatingCamera = true;
            this.camAnimStartTime = performance.now();
            this.camAnimDuration = durationMs;
            this.camAnimStartPos.copy(this.camera.position);
            this.camAnimStartRot.copy(this.camera.quaternion);
            this.camAnimStartTarget.copy(this.controls.target);
            this.camAnimTargetPos.copy(position);
            this.camAnimEndTarget.copy(target);
            const dummyCam = this.camera.clone();
            dummyCam.position.copy(position);
            dummyCam.lookAt(target);
            this.camAnimTargetRot.copy(dummyCam.quaternion);
            setTimeout(resolve, durationMs);
        });
    }

    getCameraState() {
        return { position: this.camera.position.clone(), target: this.controls.target.clone() };
    }

    setHighResVision(enabled: boolean) {
        const size = enabled ? 1024 : 256;
        this.gripperRenderTarget.setSize(size, size);
    }

    updateGripperCanvas(ctx: CanvasRenderingContext2D) {
        if (!ctx) return;
        const width = this.gripperRenderTarget.width;
        const height = this.gripperRenderTarget.height;
        const buffer = new Uint8Array(width * height * 4);
        this.renderer.readRenderTargetPixels(this.gripperRenderTarget, 0, 0, width, height, buffer);
        
        ctx.canvas.width = width;
        ctx.canvas.height = height;
        const imgData = ctx.createImageData(width, height);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const srcIdx = (y * width + x) * 4;
                const destIdx = ((height - 1 - y) * width + x) * 4;
                imgData.data[destIdx] = buffer[srcIdx];
                imgData.data[destIdx+1] = buffer[srcIdx+1];
                imgData.data[destIdx+2] = buffer[srcIdx+2];
                imgData.data[destIdx+3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    /**
     * Captures a snapshot of the current renderer state.
     * @param width Desired width of snapshot
     * @param height Desired height of snapshot
     * @param mimeType Image format (e.g. 'image/png' or 'image/jpeg')
     */
    getCanvasSnapshot(width?: number, height?: number, mimeType = 'image/jpeg'): string {
        if (width && height) {
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = width;
            tempCanvas.height = height;
            const ctx = tempCanvas.getContext('2d');
            if (ctx) {
                ctx.drawImage(this.renderer.domElement, 0, 0, width, height);
                return tempCanvas.toDataURL(mimeType, mimeType === 'image/jpeg' ? 0.8 : undefined);
            }
        }
        return this.renderer.domElement.toDataURL(mimeType, mimeType === 'image/jpeg' ? 0.8 : undefined);
    }

    // Public utility for batch clicks
    getIntersection(ndc: THREE.Vector2): THREE.Intersection | null {
        this.raycaster.setFromCamera(ndc, this.camera);
        const objects: THREE.Object3D[] = [];
        this.simGroup.traverse((c) => { if ((c as THREE.Mesh).isMesh) objects.push(c); });
        const hits = this.raycaster.intersectObjects(objects);
        return hits.length > 0 ? hits[0] : null;
    }

    addMarker(point: THREE.Vector3, colorHex: number, permanent: boolean = false) {
        const marker = new THREE.Mesh(
            new THREE.SphereGeometry(0.03, 16, 16),
            new THREE.MeshBasicMaterial({ color: colorHex })
        );
        marker.position.copy(point);
        this.erGroup.add(marker);
        
        if (!permanent) {
            setTimeout(() => {
                this.erGroup.remove(marker);
                marker.geometry.dispose();
                (marker.material as THREE.Material).dispose();
            }, 3000);
        }
    }

    project2DTo3D(x: number, y: number, cameraPos: THREE.Vector3, lookAt: THREE.Vector3): { point: THREE.Vector3, bodyId: number } | null {
        const virtCam = this.camera.clone();
        virtCam.position.copy(cameraPos);
        virtCam.lookAt(lookAt);
        virtCam.updateMatrixWorld();
        virtCam.updateProjectionMatrix(); 
        const ndc = new THREE.Vector2((x / 1000) * 2 - 1, -(y / 1000) * 2 + 1);
        this.raycaster.setFromCamera(ndc, virtCam);
        const objects: THREE.Object3D[] = [];
        this.simGroup.traverse((c) => { if ((c as THREE.Mesh).isMesh) objects.push(c); });
        const hits = this.raycaster.intersectObjects(objects);
        if (hits.length > 0) {
            let obj = hits[0].object;
            while (obj && obj.userData.bodyID === undefined && obj.parent) {
                obj = obj.parent;
            }
            const bodyId = obj && obj.userData.bodyID !== undefined ? obj.userData.bodyID : -1;
            return { point: hits[0].point, bodyId };
        }
        return null;
    }

    clearErMarkers() { this.erGroup.clear(); }

    private isHighContrast = false;

    setHighContrast(enabled: boolean) {
        this.isHighContrast = enabled;
        // Update existing markers if necessary
        this.erGroup.children.forEach(group => {
            group.children.forEach(child => {
                if ((child as THREE.Mesh).isMesh) {
                    const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
                    if (this.isHighContrast) {
                        mat.color.setHex(0xff00ff); // Magenta 
                        mat.emissive.setHex(0xaa00aa); 
                    } else {
                        mat.color.setHex(0x4f46e5); // Indigo
                        mat.emissive.setHex(0x312e81);
                    }
                }
            });
        });
    }

    addErMarker(position: THREE.Vector3, label: string, id: number) {
        const color = this.isHighContrast ? 0xff00ff : 0x4f46e5;
        const emissive = this.isHighContrast ? 0xaa00aa : 0x312e81;
        const cone = new THREE.Mesh(
            new THREE.ConeGeometry(0.015, 0.05, 16),
            new THREE.MeshStandardMaterial({ color: color, emissive: emissive })
        );
        cone.geometry.rotateX(-Math.PI / 2);
        const group = new THREE.Group();
        group.position.set(position.x, position.y, 0.01);
        group.position.z += 0.1; 
        group.userData.baseZ = group.position.z;
        group.userData.erId = id;
        group.add(cone);
        this.erGroup.add(group);
    }
    
    removeMarkerById(id: number) {
        for (let i = this.erGroup.children.length - 1; i >= 0; i--) {
            const child = this.erGroup.children[i];
            if (child.userData.erId === id) this.erGroup.remove(child);
        }
    }

    checkMarkerClick(x: number, y: number): THREE.Vector3 | null {
        const rect = this.renderer.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
        this.raycaster.setFromCamera(ndc, this.camera);
        const hits = this.raycaster.intersectObjects(this.erGroup.children, true);
        if (hits.length > 0) {
            let obj = hits[0].object;
            while(obj.parent && obj.parent !== this.erGroup) obj = obj.parent;
            return new THREE.Vector3(obj.position.x, obj.position.y, obj.userData.baseZ - 0.1);
        }
        return null;
    }

    onResize = () => {
        if (!this.container) return;
        this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    }; 

    dispose() {
        window.removeEventListener('resize', this.onResize);
        this.renderer.dispose(); 
        this.controls.dispose();
    }
}