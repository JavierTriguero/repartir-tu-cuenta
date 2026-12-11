Pod::Spec.new do |s|
  s.name           = 'ReceiptOcr'
  s.version        = '1.0.0'
  s.summary        = 'Reconocimiento de texto de tickets con Apple Vision'
  s.description    = 'Devuelve el texto de una imagen con su posición, para reconstruir las líneas de un ticket.'
  s.author         = 'Javier Triguero Pomares'
  s.homepage       = 'https://javiertrigueropomares.com'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'Vision'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files   = '**/*.{h,m,swift}'
end
