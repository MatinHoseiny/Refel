import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Trash2, Play, Pause, Volume2 } from 'lucide-react';
import './VoiceNoteRecorder.css';

const MAX_SECONDS = 90;

const fmtSec = (s) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
};

/**
 * Anti-Loom Voice Note Recorder (native browser MediaRecorder — zero third-party keys).
 * Gracefully handles devices without a microphone or denied permissions.
 */
const VoiceNoteRecorder = ({
    existingAudioUrl = null,
    existingDuration = null,
    onRecordingReady,
    onRemoveExisting,
}) => {
    const [recording, setRecording] = useState(false);
    const [seconds, setSeconds] = useState(0);
    const [localUrl, setLocalUrl] = useState(null);
    const [duration, setDuration] = useState(existingDuration || 0);
    const [playing, setPlaying] = useState(false);
    const [error, setError] = useState('');

    const recorderRef = useRef(null);
    const chunksRef = useRef([]);
    const timerRef = useRef(null);
    const audioRef = useRef(null);
    const streamRef = useRef(null);

    useEffect(() => {
        setLocalUrl(null);
        setPlaying(false);
        setSeconds(0);
        setDuration(existingDuration || 0);
        setError('');
    }, [existingAudioUrl, existingDuration]);

    useEffect(() => {
        return () => {
            clearInterval(timerRef.current);
            if (streamRef.current) {
                streamRef.current.getTracks().forEach((t) => t.stop());
            }
            if (localUrl) URL.revokeObjectURL(localUrl);
        };
    }, [localUrl]);

    const startRecording = async () => {
        setError('');
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            setError('Microphone recording is not supported in this browser.');
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;
            const preferredType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus'
                : MediaRecorder.isTypeSupported('audio/webm')
                ? 'audio/webm'
                : '';
            const recorder = preferredType
                ? new MediaRecorder(stream, { mimeType: preferredType })
                : new MediaRecorder(stream);

            chunksRef.current = [];
            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
            };
            recorder.onstop = () => {
                const mime = recorder.mimeType || 'audio/webm';
                const blob = new Blob(chunksRef.current, { type: mime });
                const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
                const file = new File([blob], `coach-note.${ext}`, { type: mime.split(';')[0] });
                const url = URL.createObjectURL(blob);
                setLocalUrl(url);
                stream.getTracks().forEach((t) => t.stop());
                streamRef.current = null;
                onRecordingReady?.(file, Math.max(1, secondsRef.current));
            };

            recorderRef.current = recorder;
            secondsRef.current = 0;
            setSeconds(0);
            recorder.start();
            setRecording(true);

            timerRef.current = setInterval(() => {
                secondsRef.current += 1;
                setSeconds(secondsRef.current);
                if (secondsRef.current >= MAX_SECONDS) {
                    stopRecording();
                }
            }, 1000);
        } catch {
            setError('Mic access blocked — allow microphone or skip voice note.');
        }
    };

    const secondsRef = useRef(0);

    const stopRecording = () => {
        clearInterval(timerRef.current);
        setRecording(false);
        setDuration(secondsRef.current);
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
        }
    };

    const clearRecording = () => {
        if (audioRef.current) {
            audioRef.current.pause();
        }
        setPlaying(false);
        if (localUrl) {
            URL.revokeObjectURL(localUrl);
            setLocalUrl(null);
            onRecordingReady?.(null, 0);
        } else if (existingAudioUrl) {
            onRemoveExisting?.();
        }
        setDuration(0);
        setSeconds(0);
    };

    const togglePlay = () => {
        if (!audioRef.current) return;
        if (playing) {
            audioRef.current.pause();
            setPlaying(false);
        } else {
            audioRef.current.play();
            setPlaying(true);
        }
    };

    const activeSrc = localUrl || existingAudioUrl;

    return (
        <div className="vnr-box">
            {activeSrc && !recording ? (
                <div className="vnr-ready">
                    <button
                        type="button"
                        className="vnr-icon-btn vnr-play"
                        onClick={togglePlay}
                        title={playing ? 'Pause voice note' : 'Play voice note'}
                    >
                        {playing ? <Pause size={14} /> : <Play size={14} />}
                    </button>
                    <div className="vnr-meta">
                        <span className="vnr-label">
                            <Volume2 size={12} /> Coach Voice Note
                        </span>
                        <span className="vnr-time">{duration ? fmtSec(duration) : 'Ready'}</span>
                    </div>
                    <audio
                        ref={audioRef}
                        src={activeSrc}
                        onEnded={() => setPlaying(false)}
                        preload="metadata"
                    />
                    <button
                        type="button"
                        className="vnr-icon-btn vnr-trash"
                        onClick={clearRecording}
                        title="Remove voice note"
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
            ) : recording ? (
                <div className="vnr-recording">
                    <span className="vnr-pulse" />
                    <div className="vnr-meta">
                        <span className="vnr-label">Recording voice feedback</span>
                        <span className="vnr-time">
                            {fmtSec(seconds)} / {fmtSec(MAX_SECONDS)}
                        </span>
                    </div>
                    <button
                        type="button"
                        className="vnr-stop-btn"
                        onClick={stopRecording}
                        title="Stop recording"
                    >
                        <Square size={12} fill="currentColor" /> Stop
                    </button>
                </div>
            ) : (
                <button type="button" className="vnr-start-btn" onClick={startRecording}>
                    <span className="vnr-mic-badge">
                        <Mic size={14} strokeWidth={1.8} />
                    </span>
                    <span className="vnr-start-copy">
                        <strong>Record 45s Voice Note</strong>
                        <small>Faster & warmer than a 10-min Loom</small>
                    </span>
                </button>
            )}
            {error && <p className="vnr-error">{error}</p>}
        </div>
    );
};

export default VoiceNoteRecorder;
