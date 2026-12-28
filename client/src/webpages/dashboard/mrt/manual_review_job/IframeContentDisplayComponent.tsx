import { useGQLPersonalSafetySettingsQuery } from '@/graphql/generated';
import { LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import FullScreenLoading from '@/components/common/FullScreenLoading';

export default function IframeContentDisplayComponent(props: {
  contentUrl: string;
}) {
  const { contentUrl } = props;

  // An empty or unset proxy URL means the content URL is rendered directly in
  // the iframe rather than routed through a content proxy.
  const trimmedProxyUrl = import.meta.env.VITE_CONTENT_PROXY_URL?.trim();
  const contentProxyUrl =
    trimmedProxyUrl && trimmedProxyUrl.length > 0 ? trimmedProxyUrl : undefined;

  const [isIframeLoading, setIsIframeLoading] = useState(true);
  const [iframeError, setIframeError] = useState<string | null>(null);

  const [state, setState] = useState<{
    blur: boolean;
    grayscale: boolean;
    sepia: boolean;
  }>({
    blur: true,
    grayscale: false,
    sepia: false,
  });

  const { blur, grayscale, sepia } = state;

  const { loading, data } = useGQLPersonalSafetySettingsQuery();
  const {
    moderatorSafetyBlurLevel = 2,
    moderatorSafetyGrayscale = true,
    moderatorSafetySepia = false,
  } = data?.me?.interfacePreferences ?? {};

  useEffect(() => {
    setState({
      blur: moderatorSafetyBlurLevel !== 0,
      grayscale: moderatorSafetyGrayscale,
      sepia: moderatorSafetySepia,
    });
  }, [
    moderatorSafetyBlurLevel,
    moderatorSafetyGrayscale,
    moderatorSafetySepia,
  ]);

  const handleIframeLoad = useCallback(
    function (elm: HTMLIFrameElement | null) {
      const sendMessage = () => {
        // The custom controls (blur/grayscale/sepia) are implemented by the
        // content proxy. Without a proxy there is no window to message.
        if (!elm?.contentWindow || !contentProxyUrl) return;
        const proxyUrl = contentProxyUrl;

        try {
          elm.contentWindow.postMessage(
            {
              type: 'customControl',
              blur: blur ? moderatorSafetyBlurLevel : 0,
              grayscale,
              sepia,
            },
            proxyUrl,
          );
        } catch (e) {
          setTimeout(() => {
            try {
              elm.contentWindow?.postMessage(
                {
                  type: 'customControl',
                  blur: blur ? moderatorSafetyBlurLevel : 0,
                  grayscale,
                  sepia,
                },
                proxyUrl,
              );
            } catch {
              // The proxy page is unreachable; leave the content as served.
            }
          }, 1000);
        }
      };

      if (!elm || isIframeLoading) {
        return;
      }

      sendMessage();
    },
    [
      blur,
      moderatorSafetyBlurLevel,
      grayscale,
      contentProxyUrl,
      isIframeLoading,
      sepia,
    ],
  );

  if (loading) {
    return <FullScreenLoading />;
  }

  // With a proxy configured, hand it the content URL to fetch/transform.
  // Otherwise, load the content URL directly in the iframe.
  const url = contentProxyUrl
    ? `${contentProxyUrl}/?contentUrl=${encodeURIComponent(contentUrl)}`
    : contentUrl;

  return (
    <div className="flex flex-col w-full p-2 isolation-auto">
      <div className="relative w-full min-h-[800px] h-[800px] border border-solid rounded-md overflow-hidden">
        {isIframeLoading && (
          <div className="absolute inset-0 flex items-center justify-center z-10 bg-white bg-opacity-75">
            <LoaderCircle className="h-8 w-8 animate-spin text-indigo-500" />
          </div>
        )}
        {iframeError && (
          <div className="absolute inset-0 flex items-center justify-center z-10 bg-white bg-opacity-75">
            <div className="text-red-500">{iframeError}</div>
          </div>
        )}
        <iframe
          key={url}
          ref={handleIframeLoad}
          title="Content Display"
          src={url}
          onLoad={() => {
            setIsIframeLoading(false);
            setIframeError(null);
          }}
          onError={(_e) => {
            setIsIframeLoading(false);
            setIframeError('Failed to load content');
          }}
          className="w-full h-full p-0 absolute inset-0"
          sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
        />
      </div>
    </div>
  );
}
