/**
 * Video Recording Engine: Combines Canvas Stream + Web Audio Stream
 * and exports as downloadable WebM / MP4 video directly in the browser.
 */
class VideoRecorder {
  constructor(canvas, audioEngine) {
    this.canvas = canvas;
    this.audioEngine = audioEngine;
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.isRecording = false;
    this.startTime = 0;
    this.timerInterval = null;

    // Callbacks
    this.onStatusChange = null;
    this.onProgress = null;
    this.onVideoReady = null;

    // Lưu file video vừa xuất để người dùng có thể bấm tải lại
    this.lastVideoUrl = null;
    this.lastFilename = '';
  }

  isSupported() {
    return typeof MediaRecorder !== 'undefined';
  }

  getBestMimeType() {
    const types = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4;codecs=avc1,mp4a'
    ];
    for (let t of types) {
      if (MediaRecorder.isTypeSupported(t)) {
        return t;
      }
    }
    return '';
  }

  startRecording() {
    if (this.isRecording) return;
    this.recordedChunks = [];

    // Capture 30 FPS video stream from canvas
    const videoStream = this.canvas.captureStream(30);

    // Get combined audio stream
    const audioStream = this.audioEngine.getAudioStream();

    // Merge tracks into a combined stream
    const combinedStream = new MediaStream();
    videoStream.getVideoTracks().forEach(track => combinedStream.addTrack(track));
    audioStream.getAudioTracks().forEach(track => combinedStream.addTrack(track));

    const mimeType = this.getBestMimeType();
    const options = mimeType ? { mimeType } : {};

    try {
      this.mediaRecorder = new MediaRecorder(combinedStream, options);
    } catch (e) {
      console.warn("Failed with options, falling back to default MediaRecorder", e);
      this.mediaRecorder = new MediaRecorder(combinedStream);
    }

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.recordedChunks.push(event.data);
      }
    };

    this.mediaRecorder.onstop = () => {
      this.finishRecording();
    };

    this.mediaRecorder.start(200); // 200ms slice
    this.isRecording = true;
    this.startTime = Date.now();

    if (this.onStatusChange) this.onStatusChange('recording');

    // Progress timer
    this.timerInterval = setInterval(() => {
      if (this.isRecording && this.onProgress) {
        const elapsedSec = Math.floor((Date.now() - this.startTime) / 1000);
        this.onProgress(elapsedSec);
      }
    }, 500);
  }

  stopRecording() {
    if (!this.isRecording || !this.mediaRecorder) return;
    this.isRecording = false;
    clearInterval(this.timerInterval);

    if (this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    if (this.onStatusChange) this.onStatusChange('processing');
  }

  finishRecording() {
    const mimeType = this.mediaRecorder.mimeType || 'video/webm';
    const blob = new Blob(this.recordedChunks, { type: mimeType });
    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
    const filename = `shorts_studio_${Date.now()}.${ext}`;
    const sizeMB = (blob.size / (1024 * 1024)).toFixed(2);

    // Giải phóng URL cũ nếu có trước khi tạo URL mới
    if (this.lastVideoUrl) {
      URL.revokeObjectURL(this.lastVideoUrl);
    }

    const url = URL.createObjectURL(blob);
    this.lastVideoUrl = url;
    this.lastFilename = filename;

    // Tự động kích hoạt tải xuống
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();

    setTimeout(() => {
      document.body.removeChild(a);
    }, 500);

    if (this.onVideoReady) {
      this.onVideoReady({ url, filename, sizeMB });
    }
    if (this.onStatusChange) this.onStatusChange('idle');
  }
}
