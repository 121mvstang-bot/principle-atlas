// 原理圖鑑｜把 three.js 與整機模型交給無人機頁的各個檔案共用（它們是一般 <script defer>，共享全域變數）
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as QUAD from './quad-model.js?v=1410';
Object.assign(window, { THREE, OrbitControls, mergeGeometries, QUAD });
