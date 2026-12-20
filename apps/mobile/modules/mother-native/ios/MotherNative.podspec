Pod::Spec.new do |s|
  s.name           = 'MotherNative'
  s.version        = '3.0.0'
  s.summary        = 'MOTHER:001 native bridge: Apple Watch, on-device sound + speech listening, CommonCrypto PBKDF2'
  s.author         = 'MOTHER:001 team'
  s.homepage       = 'https://github.com/'
  s.license        = 'MIT'
  s.platforms      = { :ios => '17.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'WatchConnectivity', 'SoundAnalysis', 'Speech', 'AVFoundation', 'Accelerate', 'CoreML', 'MapKit', 'CoreBluetooth', 'Vision'
  s.source_files   = '**/*.{h,m,swift}'
  s.resources      = '**/*.mlmodelc'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
