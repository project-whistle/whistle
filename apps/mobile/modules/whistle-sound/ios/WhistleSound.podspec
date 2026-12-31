Pod::Spec.new do |s|
  s.name = 'WhistleSound'
  s.version = '0.1.0'
  s.summary = 'Plays the two whistles of the app'
  s.license = 'MIT'
  s.author = 'Whistle contributors'
  s.homepage = 'https://github.com/project-whistle/whistle'
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.source = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.resource_bundles = { 'WhistleSound' => ['*.wav'] }
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
