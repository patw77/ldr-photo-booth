const RETAKE_TRACE = false; // flip to true to log the retake handshake/capture path
function rtrace(...args){ if(RETAKE_TRACE) console.log('[retake-trace]', ...args); }

const state = {
  nameL:'', nameR:'', interval:3,
  modelReady:false, cameraOn:false,
  shots:[], shotCount:0, isShooting:false,
  layout:4, selected:[],
  retakeIndices:[],
  stripColor:'#ffffff', pattern:'none', filter:'none',
  localStream:null, isHost:false, roomCode:'',
  peer:null, conn:null, call:null, remoteStream:null,
  remoteConnected:false, demoMode:false,
  peerConnectedBeforeTimeout:false, reconnectTimer:null,
  localPhase:'shoot', remotePhase:'shoot', remotePeerId:null,
  retake:{
    status:'idle', // 'idle' | 'requesting' | 'prompted' | 'arming' | 'running'
    id:0, activeId:null, role:null, mode:null, indices:[],
    returnPhase:null, timeoutId:null,
    localReady:false, remoteReady:false, goPending:false,
  },
};

const vid         = document.getElementById('vid');
const boothCanvas = document.getElementById('boothCanvas');
const maskCanvas  = document.getElementById('maskCanvas');
const blurCanvas  = document.getElementById('blurCanvas');
const saveCanvas  = document.getElementById('saveCanvas');
const stripCanvas = document.getElementById('stripCanvas');
const bCtx = boothCanvas.getContext('2d');
const mCtx = maskCanvas.getContext('2d');
const blCtx= blurCanvas.getContext('2d');
const sCtx = saveCanvas.getContext('2d');
const stCtx= stripCanvas.getContext('2d');
const bf   = document.getElementById('boothFrame');

const comp = document.createElement('canvas');
const compCtx = comp.getContext('2d');
const tmp = document.createElement('canvas');
const tCtx = tmp.getContext('2d');

const remoteVid    = document.getElementById('remoteVid');
const maskCanvasR  = document.getElementById('maskCanvasR');
const blurCanvasR  = document.getElementById('blurCanvasR');
const mCtxR  = maskCanvasR.getContext('2d');
const blCtxR = blurCanvasR.getContext('2d');
const compR = document.createElement('canvas');
const compCtxR = compR.getContext('2d');
const tmpR = document.createElement('canvas');
const tCtxR = tmpR.getContext('2d');
