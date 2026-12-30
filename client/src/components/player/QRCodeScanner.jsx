import { Html5QrcodeScanner } from 'html5-qrcode';
import { useEffect, useEffectEvent } from 'react';
import { useLanguage } from '../../i18n/LanguageContext.jsx';

const qrcodeRegionId = "html5qr-code-full-region";

// Creates the configuration object for Html5QrcodeScanner.
const createConfig = (props) => {
    const config = {};
    if (props.fps) {
        config.fps = props.fps;
    }
    if (props.qrbox) {
        config.qrbox = props.qrbox;
    }
    if (props.aspectRatio) {
        config.aspectRatio = props.aspectRatio;
    }
    if (props.disableFlip !== undefined) {
        config.disableFlip = props.disableFlip;
    }
    return config;
};

const QRCodeScanner = (props) => {
    const { t } = useLanguage();

    const { fps, qrbox, aspectRatio, disableFlip, verbose } = props;
    const onSuccess = useEffectEvent((...args) => props.qrCodeSuccessCallback(...args));
    const onError = useEffectEvent((...args) => props.qrCodeErrorCallback?.(...args));

    useEffect(() => {
        const config = createConfig({ fps, qrbox, aspectRatio, disableFlip });
        const html5QrcodeScanner = new Html5QrcodeScanner(qrcodeRegionId, config, verbose === true);
        html5QrcodeScanner.render(onSuccess, onError);

        // cleanup function when component will unmount
        return () => {
            html5QrcodeScanner.clear().catch(error => {
                console.error("Failed to clear html5QrcodeScanner. ", error);
            });
        };
    }, [fps, qrbox, aspectRatio, disableFlip, verbose]);

    return (
        <div
            id={qrcodeRegionId}
            style={{
                '--qr-camera-permission': JSON.stringify(t('qr.cameraPermission')),
                '--qr-scan-file': JSON.stringify(t('qr.scanFile')),
                '--qr-select-file': JSON.stringify(t('qr.selectFile')),
                '--qr-unreadable': JSON.stringify(t('qr.unreadable')),
            }}
        />
    );
};

export default QRCodeScanner;