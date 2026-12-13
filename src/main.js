import './style.css';
import { Platform } from './platform/Platform.js';
import { registerGames } from './games/index.js';

const platform = new Platform(document.getElementById('app'), registerGames());
platform.start();
