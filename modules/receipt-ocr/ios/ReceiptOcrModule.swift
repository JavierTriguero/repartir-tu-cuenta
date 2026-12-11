import ExpoModulesCore
import UIKit
import Vision

internal final class ReceiptImageException: Exception {
  override var reason: String {
    "No se pudo abrir la imagen del ticket"
  }
}

private extension CGImagePropertyOrientation {
  init(_ o: UIImage.Orientation) {
    switch o {
    case .up: self = .up
    case .upMirrored: self = .upMirrored
    case .down: self = .down
    case .downMirrored: self = .downMirrored
    case .left: self = .left
    case .leftMirrored: self = .leftMirrored
    case .right: self = .right
    case .rightMirrored: self = .rightMirrored
    @unknown default: self = .up
    }
  }
}

/// Reconoce el texto de una foto con Apple Vision, en el propio iPhone (sin conexión).
/// Devuelve cada trozo de texto con su caja normalizada (0..1, y medida desde arriba)
/// para que JavaScript pueda reconstruir las filas del ticket.
public class ReceiptOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ReceiptOcr")

    AsyncFunction("recognize") { (url: URL) async throws -> [[String: Any]] in
      guard url.isFileURL else { throw ReceiptImageException() }
      let data = try Data(contentsOf: url)
      guard let image = UIImage(data: data), let cgImage = image.cgImage else {
        throw ReceiptImageException()
      }
      let orientation = CGImagePropertyOrientation(image.imageOrientation)

      return try await withCheckedThrowingContinuation { continuation in
        DispatchQueue.global(qos: .userInitiated).async {
          do {
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = true
            request.recognitionLanguages = ["es-ES", "en-US"]
            let handler = VNImageRequestHandler(cgImage: cgImage, orientation: orientation, options: [:])
            try handler.perform([request])
            let observations = request.results ?? []
            let boxes: [[String: Any]] = observations.compactMap { o in
              guard let candidate = o.topCandidates(1).first else { return nil }
              let b = o.boundingBox
              return [
                "text": candidate.string,
                "x": Double(b.minX),
                "y": Double(1 - b.maxY),
                "w": Double(b.width),
                "h": Double(b.height),
              ]
            }
            continuation.resume(returning: boxes)
          } catch {
            continuation.resume(throwing: error)
          }
        }
      }
    }
  }
}
