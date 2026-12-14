import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ExternalLink,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  QrCode,
  Video,
  VideoOff,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { LIMITS, VideoSession } from '../types';

interface LiveVideoRoomProps {
  session: VideoSession;
  currentUid: string;
  currentName: string;
  onLeave: () => void;
  onOpenQr: () => void;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function LiveVideoRoom({
  session,
  currentUid,
  currentName,
  onLeave,
  onOpenQr,
}: LiveVideoRoomProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const activeCallIdRef = useRef<string | null>(null);

  const [statusText, setStatusText] = useState('Initializing camera and microphone...');
  const [peerName, setPeerName] = useState<string>('');
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [mediaError, setMediaError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const unsubs: (() => void)[] = [];

    async function startRoom() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        const pc = new RTCPeerConnection(ICE_SERVERS);
        pcRef.current = pc;

        const remoteStream = new MediaStream();
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
        }

        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });

        pc.ontrack = (event) => {
          event.streams[0]?.getTracks().forEach((track) => {
            remoteStream.addTrack(track);
          });
          setStatusText('Connected live');
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setStatusText('Connected live');
          } else if (pc.connectionState === 'disconnected') {
            setStatusText('Peer disconnected — waiting for rejoin');
          }
        };

        // Check for an existing waiting call in this session from another participant
        const callsCol = collection(db, 'sessions', session.id, 'calls');
        const waitingQ = query(callsCol, where('status', '==', 'waiting'), limit(5));
        const waitingSnap = await getDocs(waitingQ);
        const existingOtherCall = waitingSnap.docs.find(
          (d) => d.data().callerId !== currentUid && d.data().offerSdp,
        );

        if (existingOtherCall) {
          // Join as callee
          const callId = existingOtherCall.id;
          activeCallIdRef.current = callId;
          const callData = existingOtherCall.data();
          setPeerName(String(callData.callerName || 'Peer'));
          setStatusText(`Joining ${callData.callerName || 'peer'}...`);

          const calleeCandidatesCol = collection(
            db,
            'sessions',
            session.id,
            'calls',
            callId,
            'calleeCandidates',
          );
          pc.onicecandidate = (ev) => {
            if (ev.candidate) {
              void addDoc(calleeCandidatesCol, {
                senderId: currentUid,
                candidate: ev.candidate.candidate,
                sdpMid: ev.candidate.sdpMid ?? null,
                sdpMLineIndex: ev.candidate.sdpMLineIndex ?? null,
                createdAt: serverTimestamp(),
              }).catch(() => {});
            }
          };

          await pc.setRemoteDescription(
            new RTCSessionDescription({
              type: (callData.offerType || 'offer') as RTCSdpType,
              sdp: String(callData.offerSdp),
            }),
          );
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          await updateDoc(doc(db, 'sessions', session.id, 'calls', callId), {
            calleeId: currentUid,
            calleeName: currentName.slice(0, LIMITS.DISPLAY_NAME_MAX),
            answerSdp: (answer.sdp || '').slice(0, 12000),
            answerType: answer.type,
            status: 'connected',
            updatedAt: serverTimestamp(),
          }).catch((err) =>
            handleFirestoreError(err, OperationType.UPDATE, `sessions/${session.id}/calls/${callId}`),
          );

          const callerCandidatesUnsub = onSnapshot(
            collection(db, 'sessions', session.id, 'calls', callId, 'callerCandidates'),
            (snap) => {
              snap.docChanges().forEach((change) => {
                if (change.type === 'added') {
                  const data = change.doc.data();
                  void pc
                    .addIceCandidate(
                      new RTCIceCandidate({
                        candidate: data.candidate,
                        sdpMid: data.sdpMid ?? undefined,
                        sdpMLineIndex: data.sdpMLineIndex ?? undefined,
                      }),
                    )
                    .catch(() => {});
                }
              });
            },
          );
          unsubs.push(callerCandidatesUnsub);
        } else {
          // Create a new call room as caller
          setStatusText('Waiting for another participant to join...');
          const callRef = doc(callsCol);
          const callId = callRef.id;
          activeCallIdRef.current = callId;

          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);

          const { setDoc } = await import('firebase/firestore');
          await setDoc(callRef, {
            sessionId: session.id,
            callerId: currentUid,
            callerName: currentName.slice(0, LIMITS.DISPLAY_NAME_MAX),
            offerSdp: (offer.sdp || '').slice(0, 12000),
            offerType: offer.type,
            status: 'waiting',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((err) =>
            handleFirestoreError(err, OperationType.CREATE, `sessions/${session.id}/calls/${callId}`),
          );

          const callerCandidatesCol = collection(
            db,
            'sessions',
            session.id,
            'calls',
            callId,
            'callerCandidates',
          );
          pc.onicecandidate = (ev) => {
            if (ev.candidate) {
              void addDoc(callerCandidatesCol, {
                senderId: currentUid,
                candidate: ev.candidate.candidate,
                sdpMid: ev.candidate.sdpMid ?? null,
                sdpMLineIndex: ev.candidate.sdpMLineIndex ?? null,
                createdAt: serverTimestamp(),
              }).catch(() => {});
            }
          };

          const callDocUnsub = onSnapshot(callRef, (docSnap) => {
            const data = docSnap.data();
            if (!data) return;
            if (data.calleeName) setPeerName(String(data.calleeName));
            if (!pc.currentRemoteDescription && data.answerSdp) {
              void pc
                .setRemoteDescription(
                  new RTCSessionDescription({
                    type: (data.answerType || 'answer') as RTCSdpType,
                    sdp: String(data.answerSdp),
                  }),
                )
                .catch(() => {});
            }
          });
          unsubs.push(callDocUnsub);

          const calleeCandidatesUnsub = onSnapshot(
            collection(db, 'sessions', session.id, 'calls', callId, 'calleeCandidates'),
            (snap) => {
              snap.docChanges().forEach((change) => {
                if (change.type === 'added') {
                  const data = change.doc.data();
                  void pc
                    .addIceCandidate(
                      new RTCIceCandidate({
                        candidate: data.candidate,
                        sdpMid: data.sdpMid ?? undefined,
                        sdpMLineIndex: data.sdpMLineIndex ?? undefined,
                      }),
                    )
                    .catch(() => {});
                }
              });
            },
          );
          unsubs.push(calleeCandidatesUnsub);
        }
      } catch (err) {
        setMediaError(
          err instanceof Error
            ? err.message
            : 'Camera or microphone permission is required for built-in video.',
        );
        setStatusText('Camera/Mic unavailable — use external Meet link below');
      }
    }

    void startRoom();

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
      if (activeCallIdRef.current) {
        void updateDoc(doc(db, 'sessions', session.id, 'calls', activeCallIdRef.current), {
          status: 'ended',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      pcRef.current?.close();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [session.id, currentUid, currentName]);

  const toggleMic = () => {
    const tracks = localStreamRef.current?.getAudioTracks() || [];
    tracks.forEach((t) => {
      t.enabled = !micEnabled;
    });
    setMicEnabled(!micEnabled);
  };

  const toggleCam = () => {
    const tracks = localStreamRef.current?.getVideoTracks() || [];
    tracks.forEach((t) => {
      t.enabled = !camEnabled;
    });
    setCamEnabled(!camEnabled);
  };

  const handleScreenShare = async () => {
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = screenStream.getVideoTracks()[0];
      const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && screenTrack) {
        await sender.replaceTrack(screenTrack);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = screenStream;
        }
        screenTrack.onended = () => {
          const camTrack = localStreamRef.current?.getVideoTracks()[0];
          if (camTrack && sender) {
            void sender.replaceTrack(camTrack);
            if (localVideoRef.current && localStreamRef.current) {
              localVideoRef.current.srcObject = localStreamRef.current;
            }
          }
        };
      }
    } catch {
      // User cancelled screen share
    }
  };

  const fallbackJitsiUrl =
    session.meetingUrl ||
    `https://meet.jit.si/PeerVerse-${session.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 18)}`;

  return (
    <div className="bg-slate-900 text-white rounded-2xl overflow-hidden border border-slate-800">
      <div className="px-6 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{session.title}</h2>
          <p className="text-xs text-slate-300 mt-0.5">
            {session.topic} · {statusText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenQr}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" />
            Invite Phone QR
          </button>
          <a
            href={fallbackJitsiUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 rounded-lg"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open External Meet
          </a>
        </div>
      </div>

      {mediaError && (
        <div className="m-6 p-4 rounded-xl bg-amber-950/60 border border-amber-700 text-amber-100 text-sm">
          {mediaError} — You can click <strong>Open External Meet</strong> above to join immediately in
          Jitsi or Google Meet.
        </div>
      )}

      <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="relative aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-800">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          <span className="absolute bottom-3 left-3 px-2.5 py-1 text-xs font-medium bg-slate-900/80 rounded-md">
            You ({currentName})
          </span>
        </div>

        <div className="relative aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
          {!peerName && (
            <p className="absolute text-xs text-slate-400 px-4 text-center">
              Waiting for peer video stream — share the QR code so a friend can join from their
              phone or browser.
            </p>
          )}
          {peerName && (
            <span className="absolute bottom-3 left-3 px-2.5 py-1 text-xs font-medium bg-slate-900/80 rounded-md">
              {peerName}
            </span>
          )}
        </div>
      </div>

      <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={toggleMic}
          className={`p-3 rounded-xl transition-colors cursor-pointer ${
            micEnabled ? 'bg-slate-800 hover:bg-slate-700' : 'bg-rose-600 hover:bg-rose-500'
          }`}
          title={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
        >
          {micEnabled ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={toggleCam}
          className={`p-3 rounded-xl transition-colors cursor-pointer ${
            camEnabled ? 'bg-slate-800 hover:bg-slate-700' : 'bg-rose-600 hover:bg-rose-500'
          }`}
          title={camEnabled ? 'Turn camera off' : 'Turn camera on'}
        >
          {camEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={handleScreenShare}
          className="p-3 rounded-xl bg-slate-800 hover:bg-slate-700 transition-colors cursor-pointer"
          title="Share screen"
        >
          <MonitorUp className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onLeave}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-sm font-medium cursor-pointer"
        >
          <PhoneOff className="w-4 h-4" />
          Leave Room
        </button>
      </div>
    </div>
  );
}
