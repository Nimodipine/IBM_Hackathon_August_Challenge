import { Unity, useUnityContext } from "react-unity-webgl";

export default function SpaceBackground() {
    const { unityProvider, isLoaded } = useUnityContext({
        loaderUrl: "/unity-build/MCA1_Hackathon.loader.js",
        dataUrl: "/unity-build/MCA1_Hackathon.data",
        frameworkUrl: "/unity-build/MCA1_Hackathon.framework.js",
        codeUrl: "/unity-build/MCA1_Hackathon.wasm",
        captureAllKeyboardInput: false,
    });

    return (
        <Unity
            unityProvider={unityProvider}
            style={{
                position: "fixed",
                inset: 0,
                width: "100vw",
                height: "100vh",
                zIndex: -1,
                pointerEvents: "none", // clicks pass through to your React UI
                opacity: isLoaded ? 1 : 0,
                transition: "opacity 0.5s ease",
            }}
        />
    );
}